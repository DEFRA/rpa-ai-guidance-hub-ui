import { constants as statusCodes } from 'node:http2'
import nock from 'nock'

import { config } from '../../../src/config/config.js'
import { mergeCookies } from './cookies.js'
import { postWithCrumb } from './crumb.js'
import { loginAsDevUser } from './login.js'
import { pageOf } from './page.js'
import {
  audiencesResponse,
  checkedSourceLinkResponse,
  schemesResponse,
  stagedDocumentResponse,
  systemsResponse,
  processingResponse
} from '../../fixtures/guidance-api.js'
import {
  initiateUploadResponse,
  uploadStatusResponse
} from '../../fixtures/cdp-uploader.js'

/**
 * Steps of the create guidance journey, driven through the server, for the
 * integration tests of the pages along it.
 */

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')
const PROCESSING_URL = '/create-guidance/upload-guide/processing'
const CHOICE_URL = '/create-guidance/upload-guide/new-or-update'
const METADATA_URL = '/create-guidance/upload-guide/metadata'
const CHECK_ANSWERS_URL = '/create-guidance/upload-guide/metadata/check-answers'

function mockReferenceData () {
  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/schemes')
    .reply(statusCodes.HTTP_STATUS_OK, schemesResponse())

  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/systems')
    .reply(statusCodes.HTTP_STATUS_OK, systemsResponse())

  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/audiences')
    .reply(statusCodes.HTTP_STATUS_OK, audiencesResponse())
}

async function startMigration (server, cookie, uploadId = 'u-check') {
  nock(CDP_UPLOADER_URL)
    .post('/initiate')
    .reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({ uploadId }))

  const get = await server.inject({
    method: 'GET',
    url: '/create-guidance/upload-guide',
    headers: { cookie }
  })

  expect(get.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return mergeCookies(cookie, get.headers['set-cookie'])
}

function mockUploadScanned (uploadId = 'u-check') {
  nock(CDP_UPLOADER_URL)
    .get(`/status/${uploadId}`)
    .reply(
      statusCodes.HTTP_STATUS_OK,
      uploadStatusResponse({ uploadStatus: 'ready' })
    )
}

/**
 * Upload a file and see it scanned, before the session sees it parsed.
 */
async function completeScan (server, cookie, uploadId = 'u-check') {
  const sessionCookie = await startMigration(server, cookie, uploadId)

  mockUploadScanned(uploadId)

  const first = await server.inject({
    method: 'GET',
    url: PROCESSING_URL,
    headers: { cookie: sessionCookie }
  })

  expect(first.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return mergeCookies(sessionCookie, first.headers['set-cookie'])
}

async function completeParse (server, cookie, uploadId = 'u-check') {
  const sessionCookie = await completeScan(server, cookie, uploadId)

  mockUploadScanned(uploadId)
  nock(GUIDANCE_API_BASE_URL)
    .get('/guides/staging/file-1')
    .once()
    .reply(
      statusCodes.HTTP_STATUS_OK,
      stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) })
    )

  const second = await server.inject({
    method: 'GET',
    url: PROCESSING_URL,
    headers: { cookie: sessionCookie }
  })

  // The page now says the file is checked, and the journey goes on from there.
  expect(second.statusCode).toBe(statusCodes.HTTP_STATUS_OK)

  return mergeCookies(sessionCookie, second.headers['set-cookie'])
}

/**
 * The staged file, read when a choice is made, for the source link to start
 * with its Document ID link: here it has none.
 */
function mockStagedFileRead () {
  nock(GUIDANCE_API_BASE_URL)
    .get('/guides/staging/file-1')
    .reply(statusCodes.HTTP_STATUS_OK, stagedDocumentResponse({ processing: processingResponse({ status: 'complete' }) }))
}

/**
 * Choose to make the upload a new version of a guide.
 *
 * @param {Object} server
 * @param {string} cookie
 * @param {Object} guide - The guide, as `GET /guides/{id}` sends it
 * @returns {Promise<string>} The session's cookie
 */
async function chooseToUpdate (server, cookie, guide) {
  nock(GUIDANCE_API_BASE_URL)
    .get(`/guides/${guide.id}`)
    .reply(statusCodes.HTTP_STATUS_OK, guide)
  mockStagedFileRead()

  const response = await postWithCrumb(server, {
    url: CHOICE_URL,
    payload: { kind: 'update', guideId: guide.id, q: '' },
    headers: { cookie }
  })

  expect(response.headers.location).toBe(METADATA_URL)

  return mergeCookies(cookie, response.headers['set-cookie'])
}

/**
 * Upload a file and answer every question, up to the check page.
 *
 * @param {Object} server
 * @param {string} cookie
 * @param {Object} [options]
 * @param {Object} [options.updates] - The guide the upload is a new version
 *   of, as `GET /guides/{id}` sends it; a new guide when not given
 * @param {string} [options.sourceLink] - The SharePoint link given on the
 *   guide details screen, which the API takes; none when not given
 * @returns {Promise<string>} The session's cookie
 */
async function completeAllMetadata (server, cookie, { updates, sourceLink } = {}) {
  let sessionCookie = await completeParse(server, cookie)

  if (updates) {
    sessionCookie = await chooseToUpdate(server, sessionCookie, updates)
  }

  return completeDetails(server, sessionCookie, { sourceLink })
}

/**
 * Sign in as the dev user, upload a file and answer every question: an upload
 * ready to convert, on the check page.
 *
 * @param {Object} server
 * @param {Object} [options] - As `completeAllMetadata` takes them
 * @returns {Promise<string>} The session's cookie
 */
async function uploadReadyToConvert (server, options) {
  return completeAllMetadata(server, await loginAsDevUser(server), options)
}

/**
 * Answer both details screens, up to the check page.
 *
 * @param {Object} server
 * @param {string} cookie
 * @param {Object} [options]
 * @param {string} [options.sourceLink] - As `completeAllMetadata` takes it
 * @returns {Promise<string>} The session's cookie
 */
async function completeDetails (server, cookie, { sourceLink } = {}) {
  let sessionCookie = cookie

  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/schemes')
    .reply(statusCodes.HTTP_STATUS_OK, schemesResponse())
  if (sourceLink) {
    nock(GUIDANCE_API_BASE_URL)
      .post('/guides/source-link-checks', { link: sourceLink })
      .reply(statusCodes.HTTP_STATUS_OK, checkedSourceLinkResponse())
  }

  const guideDetailsResponse = await postWithCrumb(server, {
    url: '/create-guidance/upload-guide/metadata',
    payload: {
      guideTitle: 'Complete Guide Title',
      versionNumber: '1.0',
      schemes: ['sustainable-farming-incentive-sfi'],
      ...(sourceLink ? { sourceLink } : {})
    },
    headers: { cookie: sessionCookie }
  })

  expect(guideDetailsResponse.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
  sessionCookie = mergeCookies(
    sessionCookie,
    guideDetailsResponse.headers['set-cookie']
  )

  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/systems')
    .reply(statusCodes.HTTP_STATUS_OK, systemsResponse())
  nock(GUIDANCE_API_BASE_URL)
    .get('/reference/audiences')
    .reply(statusCodes.HTTP_STATUS_OK, audiencesResponse())

  const purposeResponse = await postWithCrumb(server, {
    url: '/create-guidance/upload-guide/metadata/purpose',
    payload: {
      owner: 'designer@example.com',
      goal: 'Clear guidance purpose',
      requirements: 'Standard training required',
      systems: ['crm'],
      audience: ['processor']
    },
    headers: { cookie: sessionCookie }
  })

  expect(purposeResponse.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
  expect(purposeResponse.headers.location).toBe(CHECK_ANSWERS_URL)
  return mergeCookies(sessionCookie, purposeResponse.headers['set-cookie'])
}

async function expectFreshUploadForm (server, cookie) {
  nock(CDP_UPLOADER_URL)
    .post('/initiate')
    .reply(statusCodes.HTTP_STATUS_OK, initiateUploadResponse({
      uploadId: 'u-next',
      uploadUrl: 'http://cdp-uploader.test/upload-and-scan/u-next'
    }))

  const response = await server.inject({
    method: 'GET',
    url: '/create-guidance/upload-guide',
    headers: { cookie }
  })

  expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
  expect(pageOf(response.payload).getByLabelText('Upload a file').form).toHaveAttribute('action', '/upload-and-scan/u-next')
}

export {
  mockStagedFileRead,
  completeAllMetadata,
  completeDetails,
  completeParse,
  completeScan,
  expectFreshUploadForm,
  mockReferenceData,
  mockUploadScanned,
  startMigration,
  uploadReadyToConvert
}
