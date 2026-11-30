import Blankie from 'blankie'

import { config } from '../../config/config.js'

// When a Google Tag Manager container ID is configured, analytics runs client
// side through Google, so the content security policy must permit scripts,
// requests and images from Tag Manager and Google Analytics: the hosts in
// Google's CSP guide for GA4 through Tag Manager. A wildcard does not match
// the apex host, so analytics.google.com is listed as well. The container ID
// is null outside analytics-enabled environments, leaving the policy
// untouched.
const gtmContainerId = config.get('googleTagManager.containerId')
const GTM_HOSTS = 'https://*.googletagmanager.com'
const GA_HOSTS = 'https://*.google-analytics.com'

const gtmScriptSrc = gtmContainerId ? [GTM_HOSTS] : []
const gtmConnectSrc = gtmContainerId
  ? [
      GA_HOSTS,
      'https://analytics.google.com',
      'https://*.analytics.google.com',
      GTM_HOSTS
    ]
  : []
const gtmImgSrc = gtmContainerId ? [GA_HOSTS, GTM_HOSTS] : []

/**
 * Manage content security policies.
 * @satisfies {import('@hapi/hapi').Plugin}
 */
const contentSecurityPolicy = {
  plugin: Blankie,
  options: {
    // Hash 'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw=' is to support a GOV.UK frontend script bundled within Nunjucks macros
    // https://frontend.design-system.service.gov.uk/import-javascript/#if-our-inline-javascript-snippet-is-blocked-by-a-content-security-policy
    defaultSrc: ['self'],
    fontSrc: ['self', 'data:'],
    connectSrc: ['self', 'wss', 'data:', ...gtmConnectSrc],
    mediaSrc: ['self'],
    styleSrc: ['self'],
    scriptSrc: [
      'self',
      "'sha256-GUQ5ad8JK5KmEWmROf3LZd9ge94daqNvd8xy9YS1iDw='",
      ...gtmScriptSrc
    ],
    imgSrc: ['self', 'data:', ...gtmImgSrc],
    frameSrc: ['self', 'data:'],
    objectSrc: ['none'],
    frameAncestors: ['none'],
    formAction: ['self'],
    manifestSrc: ['self'],
    generateNonces: true
  }
}

export { contentSecurityPolicy }
