import { isEditor } from '../server/access-control/hub-access.js'
import { listLinks } from '../infra/guidance-api/links.js'

/**
 * The guide's listed links, for a maintainer only: the icons beside them are
 * theirs. None when the list cannot be read, as the page then only shows less.
 *
 * @param {import('@hapi/hapi').Request} request
 * @param {string} guideId
 * @returns {Promise<{versionId: string|null, items: Array<{id: string, href: string, text: string}>}|null>}
 */
async function listedLinksOf (request, guideId) {
  if (!isEditor(request.auth?.credentials)) {
    return null
  }

  try {
    const { data } = await listLinks(guideId)

    return data
  } catch {
    return null
  }
}

/**
 * @param {{versionId: string|null, items: Array<{id: string, href: string, text: string, picture: string|null}>}|null} listed
 * @param {{id: string, latestVersion: {id: string}|null}} guide
 * @param {(href: string) => string} pictureHref - Where the page draws a
 *   picture from, as it rewrites the guide's
 * @returns {Array<import('../constants/link-pages.js').LinkPage>} The page of
 *   each listed link, when they are of the version shown: a save keeps a new
 *   version's links just after the version itself
 */
function linkPagesOf (listed, guide, pictureHref) {
  const shown = guide.latestVersion?.id

  if (!shown || listed?.versionId !== shown) {
    return []
  }

  return listed.items.map(item => ({
    href: item.href,
    text: item.text,
    picture: item.picture && pictureHref(item.picture),
    page: `/guides/${encodeURIComponent(guide.id)}/links/${encodeURIComponent(item.id)}`
  }))
}

export {
  linkPagesOf,
  listedLinksOf
}
