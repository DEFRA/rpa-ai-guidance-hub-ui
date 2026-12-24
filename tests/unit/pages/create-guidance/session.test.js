import { vi, describe, test, expect, beforeEach } from 'vitest'

import {
  GuideUpload,
  getGuideUpload,
  createGuideUpload,
  clearGuideUpload,
  addGuideUpload,
  setGuideUploadCompletedSteps,
  setGuideUploadMetadata,
  setGuideUploadStaged,
  getGuideUploadMetadata,
  flashConvertedGuide,
  takeConvertedGuide
} from '../../../../src/pages/create-guidance/session.js'

describe('GuideUpload session helpers', () => {
  let yar
  let request

  beforeEach(() => {
    yar = {
      set: vi.fn(),
      get: vi.fn(),
      clear: vi.fn()
    }

    request = { yar }
  })

  test('clearGuideUpload clears the session key', () => {
    clearGuideUpload(request)

    expect(yar.clear).toHaveBeenCalledWith('guide-upload')
  })

  test('createGuideUpload creates wrapper, persists to session, and hasUpload is false initially', () => {
    const upload = createGuideUpload(request)

    expect(upload).toBeTruthy()
    expect(upload.hasUpload()).toBe(false)
    expect(upload.activeUploadId).toBeNull()
    expect(upload.completedStepIds).toEqual([])
    expect(upload.metadata).toBeNull()

    expect(yar.set).toHaveBeenCalledWith('guide-upload', { uploads: [] })
  })

  test('getGuideUpload returns null when no data present', () => {
    yar.get.mockReturnValue(undefined)

    expect(getGuideUpload(request)).toBeNull()
  })

  test('getGuideUpload returns wrapper with activeUploadId and hasUpload true', () => {
    yar.get.mockReturnValue({ uploads: [{ uploadId: 'u-1', completedStepIds: [] }] })

    const upload = getGuideUpload(request)

    expect(upload.activeUploadId).toBe('u-1')
    expect(upload.hasUpload()).toBe(true)
  })

  test('the most recent upload is the active one', () => {
    yar.get.mockReturnValue({
      uploads: [
        { uploadId: 'rejected', completedStepIds: [] },
        { uploadId: 'retry', completedStepIds: [] }
      ]
    })

    expect(getGuideUpload(request).activeUploadId).toBe('retry')
  })

  test('completedStepIds belong to the active upload only', () => {
    yar.get.mockReturnValue({
      uploads: [
        { uploadId: 'rejected', completedStepIds: ['scanning'] },
        { uploadId: 'retry', completedStepIds: [] }
      ]
    })

    expect(getGuideUpload(request).completedStepIds).toEqual([])
  })

  test('tolerates upload entries saved without completedStepIds', () => {
    yar.get.mockReturnValue({ uploads: [{ uploadId: 'u-1' }] })

    expect(getGuideUpload(request).completedStepIds).toEqual([])
  })

  test('addGuideUpload appends a fresh upload and persists', () => {
    yar.get.mockReturnValue({ uploads: [{ uploadId: 'u-1', completedStepIds: ['scanning'] }] })

    addGuideUpload(request, 'u-2')

    expect(yar.set).toHaveBeenCalledWith('guide-upload', {
      uploads: [
        { uploadId: 'u-1', completedStepIds: ['scanning'] },
        { uploadId: 'u-2', completedStepIds: [] }
      ]
    })
  })

  test('addGuideUpload keeps the answers, but not the version they replace', () => {
    yar.get.mockReturnValue({
      uploads: [{
        uploadId: 'u-1',
        fileId: 'file-1',
        completedStepIds: ['scanning', 'parse'],
        metadata: { guideTitle: 'Kept' },
        updatesGuideId: 'guide-1',
        replacesVersionId: 'version-1',
        staged: true,
        submitted: true
      }]
    })

    addGuideUpload(request, 'u-2')

    expect(yar.set.mock.calls[0][1].uploads.at(-1)).toEqual({
      uploadId: 'u-2',
      completedStepIds: [],
      metadata: { guideTitle: 'Kept' },
      updatesGuideId: 'guide-1'
    })
  })

  test('setGuideUploadStaged persists against the active upload', () => {
    yar.get.mockReturnValue({ uploads: [{ uploadId: 'u-1' }] })

    setGuideUploadStaged(request)

    expect(yar.set).toHaveBeenCalledWith('guide-upload', {
      uploads: [{ uploadId: 'u-1', staged: true }]
    })
  })

  test('setGuideUploadStaged does nothing without an upload', () => {
    yar.get.mockReturnValue(null)

    setGuideUploadStaged(request)

    expect(yar.set).not.toHaveBeenCalled()
  })

  test.each([
    ['staged', { staged: true }, true],
    ['submitted', { submitted: true }, true],
    ['neither', {}, false]
  ])('wasStaged when %s', (_state, fields, expected) => {
    const upload = new GuideUpload({ uploads: [{ uploadId: 'u-1', ...fields }] })

    expect(upload.wasStaged).toBe(expected)
  })

  test('choosing the same guide again fills in the version replaced', () => {
    const upload = new GuideUpload({
      uploads: [{ uploadId: 'u-2', metadata: { guideTitle: 'Kept' }, updatesGuideId: 'guide-1' }]
    })

    upload.setUpdatesGuideId('guide-1', { guideTitle: 'From the guide' }, 'version-2')

    expect(upload.replacesVersionId).toBe('version-2')
    expect(upload.metadata).toEqual({ guideTitle: 'Kept' })
  })

  test('addGuideUpload creates a new wrapper and persists when no existing session data is present', () => {
    yar.get.mockReturnValue(undefined)

    addGuideUpload(request, 'u-1')

    expect(yar.set).toHaveBeenCalledWith('guide-upload', {
      uploads: [{ uploadId: 'u-1', completedStepIds: [] }]
    })
  })

  test('setGuideUploadCompletedSteps persists step IDs against the active upload', () => {
    yar.get.mockReturnValue({
      uploads: [
        { uploadId: 'u-1', completedStepIds: [] },
        { uploadId: 'u-2', completedStepIds: [] }
      ]
    })

    setGuideUploadCompletedSteps(request, ['scanning', 'converting'])

    expect(yar.set).toHaveBeenCalledWith('guide-upload', {
      uploads: [
        { uploadId: 'u-1', completedStepIds: [] },
        { uploadId: 'u-2', completedStepIds: ['scanning', 'converting'] }
      ]
    })
  })

  test('setGuideUploadCompletedSteps does nothing when no upload in session', () => {
    yar.get.mockReturnValue(null)

    setGuideUploadCompletedSteps(request, ['scanning'])

    expect(yar.set).not.toHaveBeenCalled()
  })

  test('setCompletedStepIds is a no-op on a wrapper with no uploads', () => {
    const upload = createGuideUpload(request)

    upload.setCompletedStepIds(['scanning'])

    expect(upload.completedStepIds).toEqual([])
  })

  test('setCompletedStepIds copies the array it is given', () => {
    const upload = createGuideUpload(request)
    const ids = ['scanning']

    upload.addUpload('u-1')
    upload.setCompletedStepIds(ids)
    ids.push('converting')

    expect(upload.completedStepIds).toEqual(['scanning'])
  })

  test('setMetadata is a no-op on a wrapper with no uploads', () => {
    const upload = createGuideUpload(request)

    upload.setMetadata({ title: 'Test' })

    expect(upload.metadata).toBeNull()
  })

  test('setMetadata merges metadata onto the active upload', () => {
    const upload = createGuideUpload(request)
    upload.addUpload('u-1')

    upload.setMetadata({ guideTitle: 'Initial Title' })
    expect(upload.metadata).toEqual({ guideTitle: 'Initial Title' })

    upload.setMetadata({ schemes: ['sfi'] })
    expect(upload.metadata).toEqual({ guideTitle: 'Initial Title', schemes: ['sfi'] })
  })

  test('setMetadata drops undefined values instead of overwriting existing keys with them', () => {
    const upload = createGuideUpload(request)
    upload.addUpload('u-1')

    upload.setMetadata({ guideTitle: 'Initial Title', schemes: ['sfi'] })
    upload.setMetadata({ guideTitle: undefined, purpose: 'Onboarding' })

    expect(upload.metadata).toEqual({
      guideTitle: 'Initial Title',
      schemes: ['sfi'],
      purpose: 'Onboarding'
    })
  })

  test('setGuideUploadMetadata persists metadata against the active upload in session', () => {
    yar.get.mockReturnValue({
      uploads: [{ uploadId: 'u-1', completedStepIds: [] }]
    })

    setGuideUploadMetadata(request, { guideTitle: 'New Guide' })

    expect(yar.set).toHaveBeenCalledWith('guide-upload', {
      uploads: [{ uploadId: 'u-1', completedStepIds: [], metadata: { guideTitle: 'New Guide' } }]
    })
  })

  test('setGuideUploadMetadata does nothing when no upload in session', () => {
    yar.get.mockReturnValue(null)

    setGuideUploadMetadata(request, { guideTitle: 'New Guide' })

    expect(yar.set).not.toHaveBeenCalled()
  })

  test('getGuideUploadMetadata returns metadata from active upload', () => {
    yar.get.mockReturnValue({
      uploads: [{ uploadId: 'u-1', metadata: { guideTitle: 'Found Guide' } }]
    })

    expect(getGuideUploadMetadata(request)).toEqual({ guideTitle: 'Found Guide' })
  })

  test('getGuideUploadMetadata returns null when no session data or no metadata', () => {
    yar.get.mockReturnValue(null)
    expect(getGuideUploadMetadata(request)).toBeNull()

    yar.get.mockReturnValue({ uploads: [{ uploadId: 'u-1' }] })
    expect(getGuideUploadMetadata(request)).toBeNull()
  })

  /**
   * Flash as yar does it: a value is queued behind any already flashed, and
   * reading a key takes every value queued for it.
   */
  function flashLikeYar () {
    const flashes = {}
    yar.flash = vi.fn((key, value) => {
      if (value !== undefined) {
        flashes[key] = [...(flashes[key] ?? []), value]
        return undefined
      }
      const taken = flashes[key] ?? []
      delete flashes[key]
      return taken
    })
  }

  /**
   * An upload with its title given, a new version of the guide given or (null)
   * a new guide.
   */
  function uploadTitled (guideTitle, updatesGuideId = null) {
    return new GuideUpload({
      uploads: [
        {
          uploadId: 'u-1',
          metadata: { guideTitle },
          updatesGuideId
        }
      ]
    })
  }

  test('takeConvertedGuide gives the flashed guide title once, then null', () => {
    flashLikeYar()

    flashConvertedGuide(request, uploadTitled('Converted Guide'))

    expect(takeConvertedGuide(request)).toEqual({ guideTitle: 'Converted Guide', isNewVersion: false, guideId: null })
    expect(takeConvertedGuide(request)).toBeNull()
  })

  test('takeConvertedGuide gives the id of the new guide the upload was converted into', () => {
    flashLikeYar()

    flashConvertedGuide(request, uploadTitled('Converted Guide'), 'document-1')

    expect(takeConvertedGuide(request)).toEqual({ guideTitle: 'Converted Guide', isNewVersion: false, guideId: 'document-1' })
  })

  test('takeConvertedGuide says when the guide converted is a new version of a guide, and gives that guide\'s id', () => {
    flashLikeYar()

    flashConvertedGuide(request, uploadTitled('Converted Guide', 'guide-1'))

    expect(takeConvertedGuide(request)).toEqual({ guideTitle: 'Converted Guide', isNewVersion: true, guideId: 'guide-1' })
  })

  test('takeConvertedGuide gives the latest guide when a second is converted before the first confirmation is seen', () => {
    flashLikeYar()

    flashConvertedGuide(request, uploadTitled('First Guide'))
    flashConvertedGuide(request, uploadTitled('Second Guide'))

    expect(takeConvertedGuide(request)).toEqual({ guideTitle: 'Second Guide', isNewVersion: false, guideId: null })
    expect(takeConvertedGuide(request)).toBeNull()
  })
})
