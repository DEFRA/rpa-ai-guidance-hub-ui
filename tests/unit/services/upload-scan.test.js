import * as uploadScan from '../../../src/services/upload-scan.js'

function uploadStatus (overrides = {}) {
  return {
    uploadStatus: 'ready',
    isReady: true,
    files: [{ fileId: 'file-1', fileStatus: 'complete' }],
    hasRejectedFiles: false,
    ...overrides
  }
}

test('reports an unknown upload as missing', () => {
  expect(uploadScan.scanOutcomeOf(null)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.MISSING
  })
})

test('reports an unsent form as awaiting its file', () => {
  const status = uploadStatus({
    uploadStatus: 'initiated',
    isReady: false,
    files: []
  })

  expect(uploadScan.scanOutcomeOf(status)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.AWAITING_FILE
  })
})

test('reports a scan in progress', () => {
  const status = uploadStatus({ uploadStatus: 'pending', isReady: false })

  expect(uploadScan.scanOutcomeOf(status)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.SCANNING
  })
})

test('reports a form sent with no file', () => {
  const status = uploadStatus({ files: [] })

  expect(uploadScan.scanOutcomeOf(status)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.NO_FILE
  })
})

test('gives the reason a file was rejected', () => {
  const status = uploadStatus({
    hasRejectedFiles: true,
    files: [
      {
        fileStatus: 'rejected',
        error: {
          code: 'FILE_VIRUS',
          message: 'The selected file contains a virus'
        }
      }
    ]
  })

  expect(uploadScan.scanOutcomeOf(status)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.REJECTED,
    message: 'The selected file contains a virus',
    errorCode: 'FILE_VIRUS'
  })
})

test('reports a rejected file that has no reason', () => {
  const status = uploadStatus({
    hasRejectedFiles: true,
    files: [{ fileStatus: 'rejected' }]
  })

  expect(uploadScan.scanOutcomeOf(status)).toEqual({
    code: uploadScan.SCAN_OUTCOMES.REJECTED,
    message: undefined,
    errorCode: undefined
  })
})

test('gives the id of a clean file', () => {
  expect(uploadScan.scanOutcomeOf(uploadStatus())).toEqual({
    code: uploadScan.SCAN_OUTCOMES.CLEAN,
    fileId: 'file-1'
  })
})
