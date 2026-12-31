import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../src/config/config.js'
import * as cdpUploaderFixtures from '../../fixtures/cdp-uploader.js'
import { findTheUserInTheApi } from './admin-api.js'
import { mergeCookies } from './cookies.js'
import { postWithCrumb } from './crumb.js'
import { loginAsDevUser } from './login.js'
import { pageOf } from './page.js'

const UPLOAD_ID = '3f0c1f6e-5b0e-4a57-9d3b-0a4a4f0b7c11'
const ZIP_FILE_ID = '8a1d2c3b-4e5f-4a6b-8c7d-9e0f1a2b3c4d'

/**
 * A signed-in administrator's browser, which keeps its cookies between
 * requests.
 */
class AdminBrowser {
  #server
  #cookie

  /**
   * @param {import('@hapi/hapi').Server} server
   * @param {string} cookie
   */
  constructor (server, cookie) {
    this.#server = server
    this.#cookie = cookie
  }

  /**
   * @param {string} url
   * @returns {Promise<import('@hapi/shot').ResponseObject>}
   */
  async get (url) {
    const response = await this.#server.inject({
      method: 'GET',
      url,
      headers: { cookie: this.#cookie }
    })

    this.#cookie = mergeCookies(this.#cookie, response.headers['set-cookie'])

    return response
  }

  /**
   * @param {string} url
   * @param {Object|string} [payload]
   * @returns {Promise<import('@hapi/shot').ResponseObject>}
   */
  async post (url, payload = {}) {
    const response = await postWithCrumb(this.#server, {
      url,
      payload,
      headers: { cookie: this.#cookie }
    })

    this.#cookie = mergeCookies(this.#cookie, response.headers['set-cookie'])

    return response
  }

  /**
   * @param {string} url
   * @returns {Promise<ReturnType<typeof pageOf>>}
   */
  async getPage (url) {
    const response = await this.get(url)

    return pageOf(response.payload)
  }
}

/**
 * Sign in as an administrator. `vi.unstubAllEnvs()` and `nock.cleanAll()`
 * undo it.
 *
 * @param {import('@hapi/hapi').Server} server
 * @returns {Promise<AdminBrowser>}
 */
async function browseAsAdmin (server) {
  vi.stubEnv('DEV_USER_ROLES', 'Hub.Viewer,Hub.Admin')
  findTheUserInTheApi()

  return new AdminBrowser(server, await loginAsDevUser(server))
}

function mockInitiate (uploadId = UPLOAD_ID) {
  return nock(config.get('cdpUploader.baseUrl'))
    .post('/initiate')
    .reply(
      statusCodes.HTTP_STATUS_OK,
      cdpUploaderFixtures.initiateUploadResponse({ uploadId })
    )
}

/**
 * @param {Object} [status] - What to change in the status of a clean zip file
 * @param {string} [uploadId]
 */
function mockScan (status = {}, uploadId = UPLOAD_ID) {
  const file = cdpUploaderFixtures.completeFile({
    fileId: ZIP_FILE_ID,
    filename: 'guides.zip'
  })

  return nock(config.get('cdpUploader.baseUrl'))
    .get(`/status/${uploadId}`)
    .reply(
      statusCodes.HTTP_STATUS_OK,
      cdpUploaderFixtures.uploadStatusResponse({ form: { file }, ...status })
    )
}

function mockUnknownUpload () {
  return nock(config.get('cdpUploader.baseUrl'))
    .get(`/status/${UPLOAD_ID}`)
    .reply(statusCodes.HTTP_STATUS_NOT_FOUND)
}

/**
 * @param {Object} batch - As the API sends it
 */
function mockBatch (batch) {
  return nock(config.get('guidanceApi.baseUrl'))
    .get(`/guides/staging/batches/${ZIP_FILE_ID}`)
    .reply(statusCodes.HTTP_STATUS_OK, batch)
}

function mockNoBatch () {
  return nock(config.get('guidanceApi.baseUrl'))
    .get(`/guides/staging/batches/${ZIP_FILE_ID}`)
    .reply(statusCodes.HTTP_STATUS_NOT_FOUND)
}

export {
  UPLOAD_ID,
  ZIP_FILE_ID,
  browseAsAdmin,
  mockBatch,
  mockInitiate,
  mockNoBatch,
  mockScan,
  mockUnknownUpload
}
