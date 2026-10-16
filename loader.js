(function () {
  var DURATION = 980
  var POWER_ON_DURATION = 1250
  var TARGET = 'MINERADIO'
  var GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&*<>'
  var loader = document.getElementById('site-loader')
  var wordmark = document.getElementById('loader-wordmark')
  var p1Logo = document.getElementById('loader-p1-logo')
  var enter = document.getElementById('loader-enter')
  var assetCount = document.getElementById('loader-assets-count')
  var start = performance.now() + POWER_ON_DURATION
  var progress = 0
  var preloadProgress = 0
  var bootReady = false
  var enterReady = false
  var entering = false
  var lastScrambleAt = 0
  var wordmarkEffectStarted = false

  function preventScroll(event) {
    event.preventDefault()
  }

  document.addEventListener('wheel', preventScroll, { passive: false, capture: true })
  document.addEventListener('touchmove', preventScroll, { passive: false, capture: true })

  window.__releaseLoaderScrollLock = function () {
    document.removeEventListener('wheel', preventScroll, { capture: true })
    document.removeEventListener('touchmove', preventScroll, { capture: true })
  }

  function easeOutCubic(value) {
    return 1 - Math.pow(1 - value, 3)
  }

  function scrambleText(revealCount) {
    var output = ''

    for (var index = 0; index < TARGET.length; index += 1) {
      output += index < revealCount
        ? TARGET[index]
        : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]
    }

    return '{' + output + '}'
  }

  window.addEventListener('mineradio:boot-ready', function () {
    bootReady = true
  }, { once: true })

  window.addEventListener('mineradio:boot-progress', function (event) {
    var nextProgress = event.detail && Number(event.detail.progress)
    if (Number.isFinite(nextProgress)) {
      preloadProgress = Math.min(1, Math.max(preloadProgress, nextProgress))
    }
  })

  function revealEnter() {
    if (!loader || !enter || enterReady) return

    enterReady = true
    loader.classList.add('site-loader--ready')
    loader.setAttribute('aria-label', '加载完成，点击进入')
    enter.disabled = false
    enter.removeAttribute('aria-hidden')
  }

  function completeWordmark() {
    if (!wordmark || wordmarkEffectStarted) return

    wordmarkEffectStarted = true
    wordmark.textContent = '{' + TARGET + '}'
    wordmark.classList.add('site-loader__wordmark--flicker')

    window.setTimeout(function () {
      wordmark.classList.remove('site-loader__wordmark--flicker')
      void wordmark.offsetWidth
      wordmark.classList.add('site-loader__wordmark--fade')

      window.setTimeout(function () {
        if (p1Logo) p1Logo.classList.add('site-loader__p1-logo--visible')
        revealEnter()
      }, 180)

      window.setTimeout(function () {
        wordmark.classList.add('site-loader__wordmark--hidden')
        wordmark.setAttribute('aria-hidden', 'true')
      }, 500)
    }, 500)
  }

  function enterSite() {
    if (!enterReady || entering) return

    entering = true
    enter.disabled = true
    loader.classList.add('site-loader--confirmed')
    window.dispatchEvent(new Event('mineradio:loader-enter'))
  }

  if (enter) enter.addEventListener('click', enterSite)

  function tick(now) {
    var raw = Math.min(Math.max((now - start) / DURATION, 0), 1)
    var stagedProgress = Math.max(easeOutCubic(raw), preloadProgress) * 0.92
    progress = bootReady
      ? Math.min(1, progress + 0.028)
      : Math.max(progress, stagedProgress)

    var revealCount = Math.min(TARGET.length, Math.floor(progress * (TARGET.length + 1)))

    if (loader) loader.style.setProperty('--loader-progress', String(progress))
    if (assetCount) assetCount.textContent = String(Math.min(20, Math.round(progress * 20)))

    if (wordmark && (now - lastScrambleAt >= 54 || progress >= 1)) {
      wordmark.textContent = progress >= 1
        ? '{' + TARGET + '}'
        : scrambleText(revealCount)
      lastScrambleAt = now
    }

    if (bootReady && progress >= 1 && !wordmarkEffectStarted) {
      completeWordmark()
    }

    if (!bootReady || progress < 1) {
      requestAnimationFrame(tick)
    }
  }

  requestAnimationFrame(tick)
})()
