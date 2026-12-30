/** @import { BatchProblem } from '../../src/services/guide-batches.js' */
/** @import { RefusedGuide } from '../../src/services/guide-batches.js' */

/**
 * guidance API response bodies.
 *
 * Single owner of every response shape the guidance API sends, so that no
 * two tests can disagree about what upstream actually returns. Each factory
 * returns a fresh array - nothing here is shared mutable state. A test stubs a
 * response with a factory from here, adding one for a new response, including
 * a test brought from another branch: lint refuses a body of its own. Guide and
 * version ids here are readable stand-ins: the API's are UUIDs.
 *
 * Verified against `src/infra/guidance-api/client.js#request`: it returns
 * `{ok, status, data}` where `data` is the parsed response body untouched -
 * a plain array of `{label, shortLabel?}` reference options, not wrapped in an
 * envelope.
 */

/**
 * Body of `GET /reference/schemes` on 200.
 *
 * @param {Array<{label: string, shortLabel?: string}>} [overrides] - Replaces the
 *   default option list entirely
 * @returns {Array<{label: string, shortLabel?: string}>}
 */
function schemesResponse (overrides) {
  return overrides ?? [
    { label: 'Sustainable Farming Incentive (SFI)', shortLabel: 'SFI' },
    { label: 'Countryside Stewardship (CS)' }
  ]
}

/**
 * Body of `GET /reference/systems` on 200.
 *
 * @param {Array<{label: string, shortLabel?: string}>} [overrides] - Replaces the
 *   default option list entirely
 * @returns {Array<{label: string, shortLabel?: string}>}
 */
function systemsResponse (overrides) {
  return overrides ?? [
    { label: 'CRM' },
    { label: 'SITI Agri' }
  ]
}

/**
 * Body of `GET /reference/audiences` on 200.
 *
 * @param {Array<{label: string, shortLabel?: string}>} [overrides] - Replaces the
 *   default option list entirely
 * @returns {Array<{label: string, shortLabel?: string}>}
 */
function audiencesResponse (overrides) {
  return overrides ?? [
    { label: 'Processor' },
    { label: 'Team leader' }
  ]
}

/**
 * The `processing` object of a staged document.
 *
 * Verified against `ProcessingResponse` in the API's `docs/openapi.json`
 * on 2026-12-22.
 *
 * @param {Object} [overrides]
 * @returns {{stage: string, status: string, steps: {completed: number, total: number|null}|null, error: {code: string, message: string, problems: Array<Object>}|null}}
 */
function processingResponse (overrides = {}) {
  return {
    stage: 'parse',
    status: 'pending',
    steps: null,
    error: null,
    ...overrides
  }
}

/**
 * The `processing.error` object of a staged document.
 *
 * Verified against `ProcessingErrorResponse` in the API's `docs/openapi.json`
 * on 2026-12-22.
 *
 * @param {Object} [overrides]
 * @returns {{code: string, message: string, problems: Array<Object>}}
 */
function processingErrorResponse (overrides = {}) {
  return {
    code: 'unexpected',
    message: 'Something went wrong',
    problems: [],
    ...overrides
  }
}

/**
 * Body of `GET /guides/staging/{fileId}` on 200.
 *
 * Verified against `StagedDocumentResponse` in the API's `docs/openapi.json`
 * on 2026-12-22.
 *
 * @param {Object} [overrides]
 * @returns {{fileId: string, processing: Object, title: string|null, version: string|null, lastModified: string|null, documentIdLink: string|null, documentId: string|null, promotedAt: string|null}}
 */
function stagedDocumentResponse (overrides = {}) {
  return {
    fileId: 'file-1',
    processing: processingResponse(),
    title: null,
    version: null,
    lastModified: null,
    documentIdLink: null,
    documentId: null,
    promotedAt: null,
    ...overrides
  }
}

const draftResponse = stagedDocumentResponse

/**
 * One entry in `processing.error.problems`.
 *
 * Verified against `ProblemResponse` in the API's `docs/openapi.json`
 * on 2026-12-22.
 *
 * @param {Object} [overrides]
 * @returns {{code: string, severity: string, locations: Array<{sectionNumber: string, sectionHeading: string, excerpt: string|null, count: number}>, details: Object}}
 */
function problemResponse (overrides = {}) {
  return {
    code: 'unsupported_picture',
    severity: 'error',
    locations: [{ sectionNumber: '3.1', sectionHeading: 'Who can apply', excerpt: null, count: 1 }],
    details: { format: 'emf', count: 1 },
    ...overrides
  }
}

/**
 * Body of `POST /guides/source-link-checks` on 200: the link's canonical link
 * when the hub takes it, or why it does not.
 *
 * Verified against the guidance API's `CheckedSourceLink` schema on
 * 2026-11-26: canonicalLink, refusal ('not-sharepoint' |
 * 'not-a-word-document'), each null when the other is set.
 *
 * @param {Object} [overrides]
 * @returns {{canonicalLink: string|null, refusal: string|null}}
 */
function checkedSourceLinkResponse (overrides = {}) {
  return {
    canonicalLink: 'https://example.sharepoint.com/teams/team1234/claims/claims%20guide.docx',
    refusal: null,
    ...overrides
  }
}

/**
 * Builds a mock guidance API `POST /guides` response: the document an
 * upload became, with its one version.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, metadata: Object, source: Object, versions: Array<Object>}}
 */
function createdGuideResponse (overrides = {}) {
  return {
    id: 'document-1',
    metadata: {},
    source: { uploadId: 'u-check', fileId: 'file-1', filename: null },
    versions: [
      {
        id: 'version-1',
        contentUrl: 's3://rpa-ai-guidance-hub-docs/document-1/version-1/guide.md',
        title: null,
        createdBy: { id: 'dev-user-123', displayName: 'Dev User' },
        createdAt: '2026-10-06T08:00:00Z'
      }
    ],
    ...overrides
  }
}

/**
 * A version as `GET /guides/{id}` and `GET /guides` send it.
 *
 * Verified against OpenAPI schema on 2026-10-12: contains id, contentUrl,
 * title, createdBy, and createdAt. The API adds versionNumber, as the author
 * gave it, null for a version made before versions had one; and, verified
 * against the `Version` schema on 2026-11-26, sourceLink, as the maintainer
 * gave it, null for a version given none.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, contentUrl: string, title: string|null, versionNumber: string|null, createdBy: Object|null, createdAt: string, sourceLink: string|null}}
 */
function versionResponse (overrides = {}) {
  return {
    id: 'version-1',
    contentUrl: 's3://rpa-ai-guidance-hub-docs/guide-1/version-1/content.md',
    title: 'Claiming the SFI payment',
    versionNumber: '1.0',
    createdBy: { id: 'dev-user-123', displayName: 'Dev User' },
    createdAt: '2026-10-06T08:00:00Z',
    sourceLink: null,
    ...overrides
  }
}

/**
 * Body of `GET /guides/{id}/links` on 200: the guide's links to Word documents
 * and folders, in its latest version whose links are kept (`versionId`, null
 * when there are none), each with the address the guide's content gives it.
 *
 * Verified against the guidance API's `GuideLinks` schema on 2026-11-30, at
 * API #92's `ddfb067`: versionId, items as `ListedLink` (id, href, kind as
 * 'word-document' | 'document-id' | 'folder', text, picture: the address of
 * the picture a link holds, null for none).
 *
 * @param {Object} [overrides]
 * @returns {{versionId: string|null, items: Array<{id: string, href: string, kind: string, text: string, picture: string|null}>}}
 */
function guideLinksResponse (overrides = {}) {
  return {
    versionId: 'version-1',
    items: [{
      id: 'version-1.1',
      href: 'https://example.sharepoint.com/:w:/r/teams/Team1234/Claims/The%20Claim%20Form.docx?d=w1',
      kind: 'word-document',
      text: 'the claim form',
      picture: null
    }],
    ...overrides
  }
}

/**
 * A guide in the hub that a link goes to: `goesTo` or `matched` in
 * `linkNowResponse`.
 *
 * Verified against the guidance API's `LinkedGuide` schema on 2026-11-30, at API
 * branch `rai-341-choose-where-a-link-goes` `7459ac5`: guideId (a guide's id, a
 * UUID), title (its latest version's, null for none), because ('choice' |
 * 'source-link').
 *
 * @param {Object} [overrides]
 * @returns {{guideId: string, title: string|null, because: string}}
 */
function linkedGuideResponse (overrides = {}) {
  return {
    guideId: '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d92',
    title: 'Fill in the claim form',
    because: 'choice',
    ...overrides
  }
}

/**
 * Body of `GET /guides/{id}/links/{linkId}` on 200: one of a guide's links,
 * where it goes now, and how far a choice for it would reach.
 *
 * Verified against the guidance API's `LinkNow` schema on 2026-11-30, at API
 * branch `rai-341-choose-where-a-link-goes` `0c19851`: id, kind, text, link (as
 * written), fileName (the file or folder it names, null for a Document ID link
 * naming none), goesTo (null, or the guide it goes to: guideId, title, because
 * 'choice' | 'source-link'), matched (null, or the guide whose source link it is,
 * whatever the choice), reach (links, guides).
 *
 * @param {Object} [overrides]
 * @returns {{id: string, kind: string, text: string, link: string, fileName: string|null, goesTo: Object|null, matched: Object|null, reach: {links: number, guides: number}}}
 */
function linkNowResponse (overrides = {}) {
  return {
    id: 'version-1.1',
    kind: 'word-document',
    text: 'the claim form',
    link: 'https://example.sharepoint.com/:w:/r/teams/Team1234/Claims/The%20Claim%20Form.docx?d=w1',
    fileName: 'The Claim Form.docx',
    goesTo: null,
    matched: null,
    reach: { links: 3, guides: 2 },
    ...overrides
  }
}

/**
 * Body of `GET /guides/{id}` on 200: a guide with its versions, newest
 * first.
 *
 * Verified against OpenAPI schema on 2026-10-12: returns id, metadata,
 * source, and versions array ordered newest first. The API adds createdAt,
 * when the guide was recorded.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, metadata: Object, source: Object, createdAt: string, versions: Array<Object>}}
 */
function guideResponse (overrides = {}) {
  return {
    id: 'guide-1',
    metadata: {
      guideTitle: 'Authored title',
      schemes: ['Sustainable Farming Incentive (SFI)'],
      systems: ['CRM'],
      audience: ['Processor'],
      owner: 'owner@example.com'
    },
    source: { uploadId: 'u-1', fileId: 'file-1', filename: 'guide.docx' },
    createdAt: '2026-10-01T09:00:00',
    versions: [versionResponse()],
    ...overrides
  }
}

/**
 * One item of `GET /guides` on 200: a guide with only its latest version.
 *
 * Verified against OpenAPI schema on 2026-10-12: guide representation
 * including id, metadata, source, and latestVersion.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, metadata: Object, source: Object, latestVersion: Object|null}}
 */
function guideSummaryResponse (overrides = {}) {
  const { versions, ...summary } = guideResponse()

  return { ...summary, latestVersion: versions[0], ...overrides }
}

/**
 * Body of `GET /guides` on 200.
 *
 * Verified against OpenAPI schema on 2026-10-12: paginated response
 * containing items array and nextCursor string or null.
 *
 * @param {Object} [overrides]
 * @returns {{items: Array<Object>, nextCursor: string|null}}
 */
function guidePageResponse (overrides = {}) {
  return { items: [guideSummaryResponse()], nextCursor: null, ...overrides }
}

/**
 * Body of `GET /guides/{guideId}/search?q=…` on 200: where the words are in the
 * guide's latest version, in each section that holds them, by the hub's anchor
 * for the section (null for the introduction). Each place is in the section's
 * text as a reader sees it, with the words there.
 *
 * Verified against the guidance API's `GuideMatches` schema on 2026-11-18:
 * versionId, and sections as `SectionMatches` items.
 *
 * @param {Object} [overrides]
 * @returns {{versionId: string, sections: Array<{anchor: string|null, matches: Array<{start: number, end: number, text: string}>}>}}
 */
function guideSearchResponse (overrides = {}) {
  return {
    versionId: 'version-1',
    sections: [{ anchor: 'introduction', matches: [{ start: 13, end: 16, text: 'Pay' }] }],
    ...overrides
  }
}

/**
 * Body of `GET /search/titles?q=…` on 200: the guides with titles like the
 * words, the likest first, each by its id and its latest version's title.
 *
 * Verified against the guidance API's `GuideTitles` schema on 2026-11-23:
 * items as `GuideTitle` (guideId, title).
 *
 * @param {Object} [overrides]
 * @returns {{items: Array<{guideId: string, title: string}>}}
 */
function guideTitlesResponse (overrides = {}) {
  return {
    items: [{ guideId: '0199b8a2-4c1e-7b3a-9d2f-6a1e3c5b7d90', title: 'Claiming the SFI payment' }],
    ...overrides
  }
}

/**
 * Body of `POST /users` (201, or 200 for a user signed in before) and of
 * `GET /users/{id}` on 200: the hub's user, with the guides and sections they
 * have pinned (`pinResponse`), in their order, and their cases
 * (`caseResponse`), in their order. By default the dev user `loginAsDevUser`
 * signs in, with nothing pinned and no cases.
 *
 * Verified against the guidance API's `User` schema on 2026-11-08: id,
 * identity, displayName, createdAt, pinned as `PinInBrief` items, and cases
 * as `CaseInBrief` items.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, identity: {tenantId: string, objectId: string}, displayName: string|null, createdAt: string, pinned: Array<{id: string, title: string|null}>, cases: Array<object>}}
 */
function userResponse (overrides = {}) {
  return {
    id: '01a18d45-0000-7000-8000-000000000001',
    identity: { tenantId: 'local-development', objectId: 'dev-user-123' },
    displayName: 'Dev User',
    createdAt: '2026-10-06T08:00:00Z',
    pinned: [],
    cases: [],
    ...overrides
  }
}

/**
 * One of `GET /users/{id}`'s pins: a guide the user has pinned, or a section of
 * one, with the guide's title. By default the whole guide `guideResponse`
 * makes, with no section.
 *
 * Verified against the guidance API's `PinInBrief` schema on 2026-11-24: id,
 * title, and sectionId, section, heading and removedInVersion, each null for a
 * whole guide; removedInVersion is null too for a section the guide still has.
 *
 * @param {Object} [overrides]
 * @returns {{id: string, title: string|null, sectionId: string|null, section: string|null, heading: string|null, removedInVersion: string|null}}
 */
function pinResponse (overrides = {}) {
  return {
    id: 'guide-1',
    title: 'Claiming the SFI payment',
    sectionId: null,
    section: null,
    heading: null,
    removedInVersion: null,
    ...overrides
  }
}

/**
 * One of `GET /users/{id}`'s cases: a case the user has bookmarked sections of
 * guides to. Its key names it wherever its reference must not go; its guides
 * come in the order first bookmarked, each with its bookmarked sections in the
 * guide's order, and each section's position among the case's bookmarks. By
 * default case W1234567, with nothing bookmarked to it.
 *
 * Verified against the guidance API's `CaseInBrief` schema on 2026-11-08: key,
 * type (`case` or `sbi`), ref, and guides as `{id, title, bookmarks}` items,
 * each bookmark `{sectionId, section, heading, position}`.
 *
 * @param {Object} [overrides]
 * @returns {{key: string, type: string, ref: string, guides: Array<{id: string, title: string|null, bookmarks: Array<{sectionId: string, section: string|null, heading: string|null, position: number}>}>}}
 */
function caseResponse (overrides = {}) {
  return {
    key: '6f1c2b3a-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    type: 'case',
    ref: 'W1234567',
    guides: [],
    ...overrides
  }
}

/**
 * One item of `GET /users/{id}/pins`: a pin, with its guide as `GET /guides`
 * lists it, its position among all the user's pins and, for a section, the
 * section's id, anchor and heading. By default a whole guide, first.
 *
 * Verified on 2026-11-08 by validating this item, with UUIDs for its ids,
 * against the guidance API's `PinnedSummary` schema, as a whole guide and as
 * a section.
 *
 * @param {Object} [overrides]
 * @returns {Object}
 */
function pinnedSummaryResponse (overrides = {}) {
  return guideSummaryResponse({ position: 0, sectionId: null, section: null, heading: null, ...overrides })
}

/**
 * Body of `GET /users/{id}/pins` on 200: the user's pins, guides and sections
 * of guides, in their order (`pinnedSummaryResponse`), and each filter's
 * counts among their guides. By default one pinned guide, and no counts.
 *
 * Verified against the guidance API's `Pinned` schema on 2026-11-05: items as
 * `PinnedSummary`, and counts of `OptionCount` by filter.
 *
 * @param {Object} [overrides]
 * @returns {{items: Array<Object>, counts: Object<string, Array<Object>>}}
 */
function pinnedGuidesResponse (overrides = {}) {
  return {
    items: [pinnedSummaryResponse()],
    counts: { audience: [], system: [], scheme: [] },
    ...overrides
  }
}

/**
 * Body of `GET /users/{id}/recently-opened` on 200: the guides the user opened
 * most recently, newest first, each as `GET /guides` lists it with when they
 * last opened it, and each filter's counts among them. By default one guide,
 * and no counts.
 *
 * Verified on 2026-11-05 by validating this body, with UUIDs for its ids,
 * against the guidance API's `RecentlyOpened` schema: items as
 * `RecentlyOpenedSummary`, and counts of `OptionCount` by filter.
 *
 * @param {Object} [overrides]
 * @returns {{items: Array<Object>, counts: Object<string, Array<Object>>}}
 */
function recentlyOpenedResponse (overrides = {}) {
  return {
    items: [guideSummaryResponse({ openedAt: '2026-11-03T17:00:00' })],
    counts: { audience: [], system: [], scheme: [] },
    ...overrides
  }
}

/**
 * Body of `GET /users/{id}/bookmarked-guides` on 200: the guides bookmarked to
 * the user's cases, each once, in the order of the cases, each as `GET /guides`
 * lists it, and each filter's counts among them. By default one guide, and no
 * counts.
 *
 * Verified on 2026-11-10 by validating this body, with UUIDs for its ids,
 * against the guidance API's `BookmarkedGuides` schema: items as
 * `DocumentSummary`, and counts of `OptionCount` by filter.
 *
 * @param {Object} [overrides]
 * @returns {{items: Array<Object>, counts: Object<string, Array<Object>>}}
 */
function bookmarkedGuidesResponse (overrides = {}) {
  return {
    items: [guideSummaryResponse()],
    counts: { audience: [], system: [], scheme: [] },
    ...overrides
  }
}

/**
 * Body of `GET /preferences/{userId}` and `PATCH /preferences/{userId}` on
 * 200: every one of the user's preferences, null for one they have not set.
 * By default none is set.
 *
 * Verified against the guidance API's `Preferences` schema on 2026-11-11:
 * these eight names in camelCase, each nullable.
 *
 * @param {Object} [overrides] - The preferences set, by name
 * @returns {Object<string, string|number|boolean|null>}
 */
function preferencesResponse (overrides = {}) {
  return {
    guideFormat: null,
    readingWidth: null,
    contentsWidth: null,
    guideInformationShown: null,
    sideNavCollapsed: null,
    sideNavWidth: null,
    sideNavPinnedCollapsed: null,
    sideNavBookmarksCollapsed: null,
    ...overrides
  }
}

/**
 * Body of a request the guidance API refuses itself: why, in words.
 *
 * Verified against the running API on 2026-11-05: `detail` as a string, unlike
 * FastAPI's own validation, which answers `detail` as a list.
 *
 * @param {Object} [overrides]
 * @returns {{detail: string}}
 */
function refusalResponse (overrides = {}) {
  return { detail: 'Refused', ...overrides }
}

/**
 * Body of DELETE /admin/search-index on 200.
 *
 * Verified against the guidance API plan (admin-search-index-rebuild/api.md)
 * on 2026-11-27: how many objects and state records the delete removed.
 *
 * @param {Object} [overrides]
 * @returns {{deletedObjects: number, deletedStateRecords: number}}
 */
function searchIndexDeletedResponse (overrides = {}) {
  return { deletedObjects: 12, deletedStateRecords: 12, ...overrides }
}

/**
 * One entry in a guide batch's `guides`.
 *
 * Verified against `BatchGuideResponse` in the API's `docs/openapi.json`
 * on 2026-12-30 (hub-api #120, not yet merged).
 *
 * @param {Object} [overrides]
 * @returns {Object}
 */
function batchGuideResponse (overrides = {}) {
  return {
    fileId: 'file-1',
    file: 'Late claims.docx',
    title: 'Assess a late claim',
    versionNumber: '2.0',
    sourceLink: 'https://example.sharepoint.com/Late%20claims.docx',
    metadata: {
      schemeYear: 2026,
      schemes: ['Countryside Stewardship'],
      owner: 'owner@example.com',
      goal: 'Decide whether a late claim can be accepted',
      requirements: 'Claim processing training',
      systems: ['CRM'],
      audience: ['Processor']
    },
    action: 'new',
    replaces: null,
    processing: processingResponse({ status: 'complete' }),
    guideId: null,
    ...overrides
  }
}

/**
 * One entry in a guide batch's `problems`.
 *
 * Verified against the guide batches' `ProblemResponse` in the API's
 * `docs/openapi.json` on 2026-12-30 (hub-api #120, not yet merged).
 *
 * @param {Object} [overrides]
 * @returns {BatchProblem}
 */
function batchProblemResponse (overrides = {}) {
  return {
    code: 'invalid_details',
    message: 'Guide 1: Must be an email address',
    file: 'Late claims.docx',
    field: 'owner',
    ...overrides
  }
}

/**
 * Body of `GET /guides/staging/batches/{fileId}` on 200.
 *
 * Verified against `BatchResponse` in the API's `docs/openapi.json` on
 * 2026-12-30 (hub-api #120, not yet merged).
 *
 * @param {Object} [overrides]
 * @returns {Object}
 */
function guideBatchResponse (overrides = {}) {
  return {
    fileId: 'zip-1',
    status: 'ready',
    createdAt: '2026-12-30T09:00:00Z',
    expiresAt: '2026-12-31T09:00:00Z',
    guides: [batchGuideResponse()],
    problems: [],
    ...overrides
  }
}

/**
 * Body of `GET /guides/staging/batches` on 200.
 *
 * Verified against `BatchesResponse` in the API's `docs/openapi.json` on
 * 2026-12-30 (hub-api #120, not yet merged).
 *
 * @param {Object} [overrides]
 * @returns {{batches: Object[]}}
 */
function guideBatchesResponse (overrides = {}) {
  return {
    batches: [{
      fileId: 'zip-1',
      status: 'ready',
      createdAt: '2026-12-30T09:00:00Z',
      expiresAt: '2026-12-31T09:00:00Z',
      guideCount: 8,
      problemCount: 0
    }],
    ...overrides
  }
}

/**
 * @typedef {Object} BatchConversionResponse
 * @property {Object} batch
 * @property {RefusedGuide[]} refused
 */

/**
 * Body of `POST /guides/staging/batches/{fileId}/conversions` on 202.
 *
 * Verified against `ConvertResponse` in the API's `docs/openapi.json` on
 * 2026-12-30 (hub-api #120, not yet merged).
 *
 * @param {Object} [overrides]
 * @returns {BatchConversionResponse}
 */
function batchConversionResponse (overrides = {}) {
  return {
    batch: guideBatchResponse(),
    refused: [],
    ...overrides
  }
}

export {
  batchConversionResponse,
  batchGuideResponse,
  batchProblemResponse,
  guideBatchResponse,
  guideBatchesResponse,
  guideLinksResponse,
  linkNowResponse,
  linkedGuideResponse,
  bookmarkedGuidesResponse,
  caseResponse,
  checkedSourceLinkResponse,
  guidePageResponse,
  guideResponse,
  guideSearchResponse,
  guideTitlesResponse,
  guideSummaryResponse,
  pinnedGuidesResponse,
  pinnedSummaryResponse,
  pinResponse,
  preferencesResponse,
  recentlyOpenedResponse,
  refusalResponse,
  versionResponse,
  schemesResponse,
  systemsResponse,
  audiencesResponse,
  problemResponse,
  processingErrorResponse,
  processingResponse,
  stagedDocumentResponse,
  draftResponse,
  createdGuideResponse,
  userResponse,
  searchIndexDeletedResponse
}
