(function () {
  var canvas = document.getElementById('loader-crt-canvas')
  var loader = document.getElementById('site-loader')
  var gl = null
  var frame = 0
  var running = true
  var startedAt = performance.now()

  function markReady(state) {
    document.documentElement.dataset.crtReady = state
    window.dispatchEvent(new Event('mineradio:crt-ready'))
  }

  function useFallback() {
    if (loader) loader.classList.add('site-loader--crt-fallback')
    markReady('fallback')
  }

  if (!canvas) {
    useFallback()
    return
  }

  try {
    gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance'
    })

    if (!gl) {
      useFallback()
      return
    }

    var vertexSource = [
      'attribute vec2 aPosition;',
      'varying vec2 vUv;',
      'void main() {',
      '  vUv = aPosition * 0.5 + 0.5;',
      '  gl_Position = vec4(aPosition, 0.0, 1.0);',
      '}'
    ].join('\n')

    var fragmentSource = [
      'precision highp float;',
      'uniform float uTime;',
      'uniform vec2 uResolution;',
      'uniform float uCurve;',
      'uniform float uCornerRadius;',
      'uniform float uVignette;',
      'uniform float uScanlines;',
      'uniform float uNoise;',
      'uniform float uGlare;',
      'uniform vec3 uBezelColor;',
      'varying vec2 vUv;',
      'float hash(vec2 p) {',
      '  p = fract(p * vec2(123.34, 456.21));',
      '  p += dot(p, p + 45.32);',
      '  return fract(p.x * p.y);',
      '}',
      'void main() {',
      '  vec2 pos = vUv * 2.0 - 1.0;',
      '  float r = dot(pos, pos);',
      '  vec2 crtPos = pos * (1.0 + r * uCurve);',
      '  vec2 crtUv = crtPos * 0.5 + 0.5;',
      '  float boundsX = step(0.0, crtUv.x) * step(crtUv.x, 1.0);',
      '  float boundsY = step(0.0, crtUv.y) * step(crtUv.y, 1.0);',
      '  if (boundsX * boundsY == 0.0) {',
      '    gl_FragColor = vec4(uBezelColor, 1.0);',
      '    return;',
      '  }',
      '  float aspect = uResolution.x / max(uResolution.y, 1.0);',
      '  vec2 p = (crtUv - 0.5) * vec2(aspect, 1.0);',
      '  vec2 q = abs(p) - vec2(0.5 * aspect - uCornerRadius, 0.5 - uCornerRadius);',
      '  float d = length(max(q, 0.0)) - uCornerRadius;',
      '  float screenMask = smoothstep(0.008, -0.008, d);',
      '  vec3 baseCol = vec3(0.98);',
      '  float vignetteX = smoothstep(0.0, 0.08, crtUv.x) * smoothstep(1.0, 0.92, crtUv.x);',
      '  float vignetteY = smoothstep(0.0, 0.08, crtUv.y) * smoothstep(1.0, 0.92, crtUv.y);',
      '  float vignette = pow(vignetteX * vignetteY, uVignette);',
      '  baseCol *= vignette;',
      '  float scanline = sin(crtUv.y * uResolution.y * 1.8 - uTime * 15.0);',
      '  scanline = scanline * 0.5 + 0.5;',
      '  baseCol -= (1.0 - scanline) * uScanlines;',
      '  float vertGrille = sin(crtUv.x * uResolution.x * 0.8);',
      '  vertGrille = vertGrille * 0.5 + 0.5;',
      '  baseCol -= (1.0 - vertGrille) * (uScanlines * 0.33);',
      '  float nR = hash(crtUv + mod(uTime, 10.0));',
      '  float nG = hash(crtUv + mod(uTime + 1.23, 10.0));',
      '  float nB = hash(crtUv + mod(uTime + 2.34, 10.0));',
      '  vec3 noiseCol = (vec3(nR, nG, nB) - 0.5) * uNoise;',
      '  baseCol += noiseCol * vignette;',
      '  float glareVal = smoothstep(-0.2, 0.6, crtPos.y - crtPos.x * 0.4)',
      '    * smoothstep(1.0, 0.3, crtPos.y);',
      '  baseCol += glareVal * uGlare * vignette;',
      '  gl_FragColor = vec4(mix(uBezelColor, baseCol, screenMask), 1.0);',
      '}'
    ].join('\n')

    function compile(type, source) {
      var shader = gl.createShader(type)
      gl.shaderSource(shader, source)
      gl.compileShader(shader)

      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        var message = gl.getShaderInfoLog(shader)
        gl.deleteShader(shader)
        throw new Error(message || 'CRT shader compilation failed')
      }

      return shader
    }

    var vertexShader = compile(gl.VERTEX_SHADER, vertexSource)
    var fragmentShader = compile(gl.FRAGMENT_SHADER, fragmentSource)
    var program = gl.createProgram()
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'CRT shader linking failed')
    }

    var positionBuffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
      -1, -1,
      1, -1,
      -1, 1,
      1, 1
    ]), gl.STATIC_DRAW)

    gl.useProgram(program)

    var positionLocation = gl.getAttribLocation(program, 'aPosition')
    gl.enableVertexAttribArray(positionLocation)
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

    var uniforms = {
      time: gl.getUniformLocation(program, 'uTime'),
      resolution: gl.getUniformLocation(program, 'uResolution'),
      curve: gl.getUniformLocation(program, 'uCurve'),
      cornerRadius: gl.getUniformLocation(program, 'uCornerRadius'),
      vignette: gl.getUniformLocation(program, 'uVignette'),
      scanlines: gl.getUniformLocation(program, 'uScanlines'),
      noise: gl.getUniformLocation(program, 'uNoise'),
      glare: gl.getUniformLocation(program, 'uGlare'),
      bezelColor: gl.getUniformLocation(program, 'uBezelColor')
    }

    function resize() {
      var width = Math.max(1, window.innerWidth)
      var height = Math.max(1, window.innerHeight)
      var pixelRatio = Math.min(window.devicePixelRatio || 1, 1)
      var mobile = width < 768
      var tablet = width >= 768 && width < 1024
      var factor = mobile ? 0.4 : tablet ? 0.7 : 1
      var detailFactor = mobile ? 0.6 : tablet ? 0.8 : 1

      canvas.width = Math.round(width * pixelRatio)
      canvas.height = Math.round(height * pixelRatio)
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.useProgram(program)
      gl.uniform2f(uniforms.resolution, width, height)
      gl.uniform1f(uniforms.curve, 0.0635 * factor)
      gl.uniform1f(uniforms.cornerRadius, 0.06)
      gl.uniform1f(uniforms.vignette, 0.06 * detailFactor)
      gl.uniform1f(uniforms.scanlines, 0.0426 * (mobile ? 0.5 : tablet ? 0.75 : 1))
      gl.uniform1f(uniforms.noise, 0.113 * detailFactor)
      gl.uniform1f(uniforms.glare, 0.08 * detailFactor)
      gl.uniform3f(uniforms.bezelColor, 0, 0, 0)
    }

    function render(now) {
      gl.useProgram(program)
      gl.uniform1f(uniforms.time, (now - startedAt) / 1000)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    }

    function animate(now) {
      if (!running) return
      render(now)
      frame = requestAnimationFrame(animate)
    }

    function cleanup() {
      if (!running) return
      running = false
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', resize)
      gl.deleteBuffer(positionBuffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)

      var loseContext = gl.getExtension('WEBGL_lose_context')
      if (loseContext) loseContext.loseContext()
    }

    resize()
    render(performance.now())
    frame = requestAnimationFrame(animate)
    window.addEventListener('resize', resize, { passive: true })
    window.addEventListener('mineradio:loader-enter', function () {
      window.setTimeout(cleanup, 650)
    }, { once: true })
    markReady('true')
  } catch (error) {
    useFallback()
  }
})()
