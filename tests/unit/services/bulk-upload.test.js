import { config } from '../../../src/config/config.js'
import { statusCodes } from '../../../src/constants/status-codes.js'

import * as uploadsApi from '../../../src/infra/cdp-uploader/uploads.js'
import * as batchApi from '../../../src/infra/guidance-api/guide-batches.js'
import * as bulkUploadService from '../../../src/services/bulk-upload.js'
import { SCAN_OUTCOMES } from '../../../src/services/upload-scan.js'
import * as cdpUploaderFixtures from '../../fixtures/cdp-uploader.js'
import * as guidanceApiFixtures from '../../fixtures/guidance-api.js'

vi.mock('../../../src/infra/cdp-uploader/uploads.js')
vi.mock('../../../src/infra/guidance-api/guide-batches.js')

const NOT_FOUND = {
  ok: false,
  status: statusCodes.HTTP_STATUS_NOT_FOUND,
  data: null
}

function ok (data) {
  return { ok: true, status: statusCodes.HTTP_STATUS_OK, data }
}

describe('bulk-upload service', () => {
  describe('startBulkUpload', () => {
    const originalMaxFileSize = config.get('cdpUploader.bulkMaxFileSize')

    beforeEach(() => {
      uploadsApi.initiateUpload.mockResolvedValue(
        ok(cdpUploaderFixtures.initiateUploadResponse({ uploadId: 'up-zip' }))
      )
    })

    afterEach(() => {
      config.set('cdpUploader.bulkMaxFileSize', originalMaxFileSize)
    })

    test('asks for one zip file, delivered to the batch callback', async () => {
      const uploadId = await bulkUploadService.startBulkUpload(
        '/admin/guides/upload/processing'
      )

      expect(uploadId).toBe('up-zip')
      expect(uploadsApi.initiateUpload).toHaveBeenCalledWith({
        redirect: '/admin/guides/upload/processing',
        s3Bucket: 'rpa-ai-guidance-hub-source-docs',
        callback: 'http://localhost:3001/guides/staging/batches/callback',
        mimeTypes: ['application/zip', 'application/x-zip-compressed'],
        maxFileSize: 500000000
      })
    })

    test('sends the configured size limit', async () => {
      config.set('cdpUploader.bulkMaxFileSize', 1000)

      await bulkUploadService.startBulkUpload('/admin/guides/upload/processing')

      expect(uploadsApi.initiateUpload).toHaveBeenCalledWith(
        expect.objectContaining({ maxFileSize: 1000 })
      )
    })
  })

  describe('getScanProgress', () => {
    test('gives the id of a clean zip file', async () => {
      const form = {
        file: cdpUploaderFixtures.completeFile({
          fileId: 'zip-1',
          filename: 'guides.zip'
        })
      }
      uploadsApi.getUploadStatus.mockResolvedValue(
        ok(cdpUploaderFixtures.uploadStatusResponse({ form }))
      )

      expect(await bulkUploadService.getScanProgress('up-zip')).toEqual({
        code: SCAN_OUTCOMES.CLEAN,
        fileId: 'zip-1'
      })
    })

    test('gives the reason a zip file was rejected', async () => {
      const form = {
        file: cdpUploaderFixtures.rejectedFile({
          errorCode: 'FILE_INVALID_TYPE',
          errorMessage: 'The selected file must be a ZIP'
        })
      }
      uploadsApi.getUploadStatus.mockResolvedValue(
        ok(
          cdpUploaderFixtures.uploadStatusResponse({
            form,
            numberOfRejectedFiles: 1
          })
        )
      )

      expect(await bulkUploadService.getScanProgress('up-zip')).toEqual({
        code: SCAN_OUTCOMES.REJECTED,
        message: 'The selected file must be a ZIP',
        errorCode: 'FILE_INVALID_TYPE'
      })
    })

    test('reports an unknown upload', async () => {
      uploadsApi.getUploadStatus.mockResolvedValue(NOT_FOUND)

      expect(await bulkUploadService.getScanProgress('up-zip')).toEqual({
        code: SCAN_OUTCOMES.MISSING
      })
    })
  })

  describe('getImportProgress', () => {
    test('reports a batch the API does not have', async () => {
      batchApi.getGuideBatch.mockResolvedValue(NOT_FOUND)

      expect(await bulkUploadService.getImportProgress('zip-1')).toEqual({
        code: bulkUploadService.IMPORT_OUTCOMES.NOT_FOUND
      })
    })

    test('counts the documents checked so far', async () => {
      const guides = [
        guidanceApiFixtures.batchGuideResponse(),
        guidanceApiFixtures.batchGuideResponse({
          processing: guidanceApiFixtures.processingResponse()
        })
      ]
      batchApi.getGuideBatch.mockResolvedValue(
        ok(
          guidanceApiFixtures.guideBatchResponse({
            status: 'processing',
            guides
          })
        )
      )

      expect(await bulkUploadService.getImportProgress('zip-1')).toMatchObject({
        code: bulkUploadService.IMPORT_OUTCOMES.CHECKING,
        counts: { done: 1, total: 2 }
      })
    })

    test.each([
      ['ready', bulkUploadService.IMPORT_OUTCOMES.READY],
      ['failed', bulkUploadService.IMPORT_OUTCOMES.FAILED]
    ])('returns a %s batch', async (status, code) => {
      batchApi.getGuideBatch.mockResolvedValue(
        ok(guidanceApiFixtures.guideBatchResponse({ status }))
      )

      expect(await bulkUploadService.getImportProgress('zip-1')).toMatchObject({
        code,
        batch: { fileId: 'zip-1', status }
      })
    })
  })
})
