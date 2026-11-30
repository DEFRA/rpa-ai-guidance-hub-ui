// @vitest-environment jsdom
import path from 'node:path'

import nunjucks from 'nunjucks'

import {
  getCookieConsent,
  hasConsentBeenSet,
  initCookieBanner,
  initCookiesPage,
  loadGoogleTagManager,
  removeAnalyticsCookies,
  setCookieConsent,
  updateAnalyticsConsent
} from '../../../../src/client/javascripts/cookie-consent.js'

const GTM_SCRIPT = 'script[src*="googletagmanager.com/gtm.js"]'

function clearCookies () {
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; path=/; max-age=0`
  }
}

// The real banner template, so these tests cannot drift from the markup the
// server sends.
const nunjucksEnvironment = nunjucks.configure(
  ['node_modules/govuk-frontend/dist', path.join(process.cwd(), 'src/pages')],
  { autoescape: true, trimBlocks: true, lstripBlocks: true }
)

function bannerHtml ({ hidden = false, accepted = false } = {}) {
  return nunjucksEnvironment.render('common/cookie-banner.njk', {
    gtmContainerId: 'GTM-TEST123',
    serviceName: 'Test service',
    currentUrl: '/',
    cookieConsentSet: hidden,
    cookieAction: accepted ? 'accept' : null
  })
}

function messagesOf () {
  return [...document.querySelectorAll('.govuk-cookie-banner__message')]
}

function submit (form) {
  form.dispatchEvent(new Event('submit', { cancelable: true }))
}

beforeEach(() => {
  clearCookies()
  document.head.innerHTML = ''
  document.body.innerHTML = ''
  delete globalThis.dataLayer
  delete globalThis.gtag
})

// What the layout defines when a container ID is configured.
function stubGtag () {
  globalThis.gtag = vi.fn()

  return globalThis.gtag
}

describe('cookie consent storage', () => {
  test('a saved choice reads back', () => {
    setCookieConsent({ analytics: true })

    expect(getCookieConsent()).toEqual({ analytics: true })
    expect(hasConsentBeenSet()).toBe(true)
  })

  test('there is no choice until one is saved', () => {
    expect(getCookieConsent()).toBeNull()
    expect(hasConsentBeenSet()).toBe(false)
  })

  test('a cookie that is not JSON is no choice', () => {
    document.cookie = 'defra_cookies_policy=oops; path=/'

    expect(getCookieConsent()).toBeNull()
  })
})

describe('loadGoogleTagManager', () => {
  test('adds the Tag Manager script for the container', () => {
    loadGoogleTagManager('GTM-TEST123')

    expect(document.querySelector(GTM_SCRIPT))
      .toHaveAttribute('src', 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST123')
  })

  test('adds it only once', () => {
    loadGoogleTagManager('GTM-TEST123')
    loadGoogleTagManager('GTM-TEST123')

    expect(document.querySelectorAll(GTM_SCRIPT)).toHaveLength(1)
  })

  test('adds nothing without a container ID', () => {
    loadGoogleTagManager(undefined)

    expect(document.querySelector(GTM_SCRIPT)).toBeNull()
  })
})

describe('updateAnalyticsConsent', () => {
  test('grants analytics storage', () => {
    const gtag = stubGtag()

    updateAnalyticsConsent(true)

    expect(gtag).toHaveBeenCalledWith(
      'consent', 'update', { analytics_storage: 'granted' })
  })

  test('denies analytics storage', () => {
    const gtag = stubGtag()

    updateAnalyticsConsent(false)

    expect(gtag).toHaveBeenCalledWith(
      'consent', 'update', { analytics_storage: 'denied' })
  })

  test('does nothing without gtag', () => {
    expect(() => updateAnalyticsConsent(true)).not.toThrow()
  })
})

describe('removeAnalyticsCookies', () => {
  test('removes Google Analytics cookies and leaves the rest', () => {
    document.cookie = '_ga=1; path=/'
    document.cookie = '_ga_ABC=2; path=/'
    document.cookie = 'other=3; path=/'

    removeAnalyticsCookies()

    expect(document.cookie).toBe('other=3')
  })
})

describe('initCookieBanner', () => {
  test('does nothing when the page has no banner', () => {
    expect(() => initCookieBanner()).not.toThrow()
  })

  describe('when no choice has been made', () => {
    let gtag

    beforeEach(() => {
      gtag = stubGtag()
      document.body.innerHTML = bannerHtml()
      initCookieBanner()
    })

    test('accepting saves the choice, loads analytics and says so', () => {
      submit(document.querySelector('form'))

      const [main, accepted] = messagesOf()
      expect(getCookieConsent()).toEqual({ analytics: true })
      expect(gtag).toHaveBeenCalledWith(
        'consent', 'update', { analytics_storage: 'granted' })
      expect(document.querySelector(GTM_SCRIPT)).not.toBeNull()
      expect(main).toHaveAttribute('hidden')
      expect(accepted).not.toHaveAttribute('hidden')
    })

    test('rejecting saves the choice, loads nothing and says so', () => {
      document.cookie = '_ga=1; path=/'

      submit(document.querySelectorAll('form')[1])

      const [main, , rejected] = messagesOf()
      expect(getCookieConsent()).toEqual({ analytics: false })
      expect(gtag).toHaveBeenCalledWith(
        'consent', 'update', { analytics_storage: 'denied' })
      expect(document.cookie).not.toContain('_ga=')
      expect(document.querySelector(GTM_SCRIPT)).toBeNull()
      expect(main).toHaveAttribute('hidden')
      expect(rejected).not.toHaveAttribute('hidden')
    })

    test('hiding the message hides the banner', () => {
      document.querySelectorAll('[role="alert"] button')[0].click()

      expect(document.querySelector('.govuk-cookie-banner'))
        .toHaveAttribute('hidden')
    })
  })

  describe('when a choice was made earlier', () => {
    test('hides the banner and adds nothing', () => {
      setCookieConsent({ analytics: true })
      document.body.innerHTML = bannerHtml({ hidden: true })

      initCookieBanner()

      expect(document.querySelector('.govuk-cookie-banner'))
        .toHaveAttribute('hidden')
      expect(document.querySelector(GTM_SCRIPT)).toBeNull()
    })
  })

  describe('when accepted without JavaScript', () => {
    test('keeps the accepted message', () => {
      setCookieConsent({ analytics: true })
      document.body.innerHTML = bannerHtml({ accepted: true })

      initCookieBanner()

      expect(document.querySelector('.govuk-cookie-banner'))
        .not.toHaveAttribute('hidden')
      expect(document.querySelector(GTM_SCRIPT)).toBeNull()
    })
  })
})

describe('initCookiesPage', () => {
  function pageHtml (value) {
    return `
      ${bannerHtml()}
      <form id="cookies-form">
        <input type="radio" name="analytics" value="yes"${value === 'yes' ? ' checked' : ''}>
        <input type="radio" name="analytics" value="no"${value === 'no' ? ' checked' : ''}>
      </form>`
  }

  test('does nothing when the page has no cookies form', () => {
    expect(() => initCookiesPage()).not.toThrow()
  })

  test('saving Yes stores the choice and loads analytics', () => {
    const gtag = stubGtag()
    document.body.innerHTML = pageHtml('yes')
    initCookiesPage()

    submit(document.getElementById('cookies-form'))

    expect(getCookieConsent()).toEqual({ analytics: true })
    expect(gtag).toHaveBeenCalledWith(
      'consent', 'update', { analytics_storage: 'granted' })
    expect(document.querySelector(GTM_SCRIPT)).not.toBeNull()
  })

  test('saving No stores the choice and removes Google Analytics cookies', () => {
    const gtag = stubGtag()
    document.cookie = '_ga=1; path=/'
    document.body.innerHTML = pageHtml('no')
    initCookiesPage()

    submit(document.getElementById('cookies-form'))

    expect(getCookieConsent()).toEqual({ analytics: false })
    expect(gtag).toHaveBeenCalledWith(
      'consent', 'update', { analytics_storage: 'denied' })
    expect(document.cookie).not.toContain('_ga=')
    expect(document.querySelector(GTM_SCRIPT)).toBeNull()
  })

  test('saving without choosing stores nothing', () => {
    document.body.innerHTML = pageHtml()
    initCookiesPage()

    submit(document.getElementById('cookies-form'))

    expect(getCookieConsent()).toBeNull()
  })
})
