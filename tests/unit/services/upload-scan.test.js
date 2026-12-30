import {
  SCAN_OUTCOMES,
  scanOutcomeOf
} from '../../../src/services/upload-scan.js'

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
  expect(scanOutcomeOf(null)).toEqual({ code: SCAN_OUTCOMES.MISSING })
})

test('reports an unsent form as awaiting its file', () => {
  const status = uploadStatus({
    uploadStatus: 'initiated',
    isReady: false,
    files: []
  })

  expect(scanOutcomeOf(status)).toEqual({ code: SCAN_OUTCOMES.AWAITING_FILE })
})

test('reports a scan in progress', () => {
  const status = uploadStatus({ uploadStatus: 'pending', isReady: false })

  expect(scanOutcomeOf(status)).toEqual({ code: SCAN_OUTCOMES.SCANNING })
})

test('reports a form sent with no file', () => {
  const status = uploadStatus({ files: [] })

  expect(scanOutcomeOf(status)).toEqual({ code: SCAN_OUTCOMES.NO_FILE })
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

  expect(scanOutcomeOf(status)).toEqual({
    code: SCAN_OUTCOMES.REJECTED,
    message: 'The selected file contains a virus'
  })
})

test('reports a rejected file that has no reason', () => {
  const status = uploadStatus({
    hasRejectedFiles: true,
    files: [{ fileStatus: 'rejected' }]
  })

  expect(scanOutcomeOf(status)).toEqual({
    code: SCAN_OUTCOMES.REJECTED,
    message: undefined
  })
})

test('gives the id of a clean file', () => {
  expect(scanOutcomeOf(uploadStatus())).toEqual({
    code: SCAN_OUTCOMES.CLEAN,
    fileId: 'file-1'
  })
})
