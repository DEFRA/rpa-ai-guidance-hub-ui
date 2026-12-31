import { constants as statusCodes } from 'node:http2'

import nock from 'nock'

import { config } from '../../../../../../src/config/config.js'
import { createServer } from '../../../../../../src/server/server.js'
import * as bulkUpload from '../../../../helpers/bulk-upload.js'
import { pageOf } from '../../../../helpers/page.js'

const UPLOAD_URL = '/admin/guides/upload'
const PROCESSING_URL = '/admin/guides/upload/processing'

function mockUnsentUpload (uploadId) {
  bulkUpload.mockScan({ uploadStatus: 'initiated', form: {} }, uploadId)
}

describe('Bulk upload form', () => {
  const originalFlag = config.get('featureFlags.guideManagement')

  let server
  let browser

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server.stop()
  })

  beforeEach(async () => {
    config.set('featureFlags.guideManagement', true)
    browser = await bulkUpload.browseAsAdmin(server)
  })

  afterEach(() => {
    config.set('featureFlags.guideManagement', originalFlag)
    vi.unstubAllEnvs()
    nock.cleanAll()
  })

  async function startUpload () {
    bulkUpload.mockInitiate()
    await browser.get(UPLOAD_URL)
  }

  test('is not found with guide management off', async () => {
    config.set('featureFlags.guideManagement', false)

    const response = await browser.get(UPLOAD_URL)

    expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_NOT_FOUND)
  })

  test('sends one zip file to cdp-uploader', async () => {
    bulkUpload.mockInitiate()

    const response = await browser.get(UPLOAD_URL)
    const page = pageOf(response.payload)
    const field = page.getByLabelText('Upload a zip file')

    expect(field.form).toHaveAttribute(
      'action',
      `/upload-and-scan/${bulkUpload.UPLOAD_ID}`
    )
    expect(field.form).toHaveAttribute('data-upload-form')
    expect(field).not.toHaveAttribute('multiple')
    expect(field).toHaveAccessibleDescription(
      'One .zip file of up to 500MB, with up to 100 guides and 500 files in it. ' +
      'Each file can be up to 100MB.'
    )
    expect(response.headers['cache-control']).toBe('no-store')
  })

  test('shows an example manifest', async () => {
    bulkUpload.mockInitiate()

    const page = await browser.getPage(UPLOAD_URL)
    const example = page.getByText(/"defaults"/)

    expect(JSON.parse(example.textContent)).toHaveProperty(
      'guides.0.file',
      'Claims.docx'
    )
  })

  test('keeps an upload that has not been sent', async () => {
    await startUpload()
    mockUnsentUpload()

    const page = await browser.getPage(UPLOAD_URL)

    expect(page.getByLabelText('Upload a zip file').form).toHaveAttribute(
      'action',
      `/upload-and-scan/${bulkUpload.UPLOAD_ID}`
    )
  })

  test('follows an upload still being scanned', async () => {
    await startUpload()
    bulkUpload.mockScan({ uploadStatus: 'pending' })

    const response = await browser.get(UPLOAD_URL)

    expect(response.headers.location).toBe(PROCESSING_URL)
  })

  test('starts again once an upload is sent', async () => {
    await startUpload()
    bulkUpload.mockScan()
    bulkUpload.mockInitiate('a-new-upload')

    const page = await browser.getPage(UPLOAD_URL)

    expect(page.getByLabelText('Upload a zip file').form)
      .toHaveAttribute('action', '/upload-and-scan/a-new-upload')
  })

  test('is an error page when cdp-uploader is down', async () => {
    nock(config.get('cdpUploader.baseUrl'))
      .post('/initiate')
      .reply(statusCodes.HTTP_STATUS_SERVICE_UNAVAILABLE)

    const response = await browser.get(UPLOAD_URL)

    expect(response.statusCode)
      .toBe(statusCodes.HTTP_STATUS_INTERNAL_SERVER_ERROR)
  })
})
