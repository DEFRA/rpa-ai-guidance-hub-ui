/**
 * The words of every message the UI shows: errors, empty lists, statuses and
 * notifications.
 *
 * Tests take a message's words from here, never from `src/`. A test that took
 * them from the code it checks would agree with that code whatever it said.
 * Each object has the name of the source object it restates. When a message's
 * words change in the source, the tests that find it fail until its words are
 * changed here too, so every message needs a test that finds it.
 *
 * A message the source builds from a template is written out here as the
 * sentences tests use, so nothing here repeats the source's logic.
 */

const HUB_MESSAGES = Object.freeze({
  noneMatch: 'No guides match your search or filters. Try removing some filters or using different search terms.',
  noneOpened: "You haven't opened any guidance yet. Any guidance you open will appear here.",
  nonePinned: 'You have not pinned any guidance yet. Select <strong>Pin guide</strong> on a guide, or the star next to a section heading, to add it here.',
  noneBookmarked: "You haven't bookmarked any guidance yet. Bookmark a section of a guide to add it here.",
  noGuides: 'There are no guides yet.'
})

const SIDE_NAV_MESSAGES = Object.freeze({
  nonePinned: "You haven't pinned any guidance yet.",
  noCaseBookmarks: "You haven't bookmarked any guidance to a case yet."
})

const BOOKMARK_MESSAGES = Object.freeze({
  noChoice: 'Select if you are bookmarking to an existing or new case ID or SBI application number',
  selectExistingCase: 'Select an existing case ID',
  enterCase: 'Enter a case ID',
  enterSbi: 'Enter an SBI application number',
  changedSince: 'Your case bookmarks changed while this page was open. Choose again.',
  casesUnreadable: 'The case bookmarks cannot be read'
})

const HEADING_BOOKMARK_MESSAGES = Object.freeze({
  bookmarkedToCase: 'Bookmarked to Case W1234567',
  bookmarkedToCaseAndSbi: 'Bookmarked to Case W1234567, SBI 123456789'
})

const PIN_MESSAGES = Object.freeze({
  notSaved: 'Your pin was not saved. Try again.'
})

const UPLOAD_MESSAGES = Object.freeze({
  alreadyUploaded: 'You have already uploaded a document for this guide'
})

const UPLOAD_STEP_MESSAGES = Object.freeze({
  notChecked: 'The selected file could not be checked. Upload it again.',
  notUploaded: 'The selected file could not be uploaded. Upload a different file.',
  noFile: 'Select a Word document to upload',
  notFound: 'Your upload could not be found. Upload the document again.',
  cannotOpen: 'This file cannot be opened',
  cannotOpenDetail: 'Check you selected the correct file and that it has not been corrupted, then upload it again. If this keeps happening, contact the support team.'
})

const METADATA_MESSAGES = Object.freeze({
  titleRequired: 'Enter the guidance title',
  titleTooLong: 'Guidance title must be 200 characters or fewer',
  versionNumberRequired: 'Enter the version number',
  versionNumberFormat: 'Enter the version number as 2 whole numbers with a full stop between them, for example 1.0',
  schemeRequired: 'Select at least one scheme this guidance relates to',
  sourceLinkNotSharepoint: 'Enter a SharePoint link to the Word document. In SharePoint, select the document, then select Copy link',
  sourceLinkNotAWordDocument: 'Enter a link to a Word document, not to a folder, a page or another kind of file. In SharePoint, select the document, then select Copy link'
})

const PURPOSE_MESSAGES = Object.freeze({
  ownerRequired: 'Enter an email address',
  ownerFormat: 'Enter an email address in the correct format',
  goalRequired: 'Enter what this guidance aims to achieve',
  goalTooLong: 'Purpose must be 200 characters or fewer',
  requirementsRequired: 'Enter what users need to perform or understand',
  systemsRequired: 'Select the systems this guidance uses',
  audienceRequired: 'Select who this guidance is for'
})

/** Keyed by the guides service's result codes, as the source's object is. */
const REFUSAL_MESSAGES = Object.freeze({
  uploadExpired: 'The uploaded document has expired. Upload it again',
  parsePending: 'The uploaded document is still being processed. Wait a few seconds, then select Convert document again',
  parseFailed: 'The uploaded document cannot be opened. Check you selected the correct file and that it has not been corrupted, then upload it again. If this keeps happening, contact the support team',
  replacedFirst: (guideTitle) => `Someone saved a newer version of ‘${guideTitle}’ after you chose it. Check the newer version, then upload your file again`,
  keptForAnother: 'This document is already being converted into the guide you chose first. Choose that guide again, or start again and upload the document again'
})

const CONVERSION_MESSAGES = Object.freeze({
  failed: 'The document could not be converted',
  failedDetail: 'Go back to check your answers and select Convert document again. If this keeps happening, contact the support team',
  expired: 'The uploaded document has expired',
  expiredDetail: 'Upload it again',
  notConverted: 'The document could not be converted',
  notConvertedDetail: 'Upload it again. If this keeps happening, contact the support team'
})

const FAILURE_MESSAGES = Object.freeze({
  notWordDocument: 'The selected file is not a Word document',
  notWordDocumentDetail: 'Save it as a Word document (.docx), then upload it again.',
  damaged: 'This file cannot be opened',
  damagedDetail: 'It may be damaged. Open it in Word and save it again, then upload it again. If this keeps happening, contact the support team.',
  unsupported: 'Your guide could not be converted',
  unsupportedDetail: 'It has content that cannot be converted. Contact the support team to find out what needs changing.'
})

const PROBLEM_MESSAGES = Object.freeze({
  pictureHeading: 'Some pictures need replacing',
  pictureSummary: 'The Hub cannot read one or more pictures in your document. You need to replace them.',
  pictureLookFor: 'Look for screenshots with a box, arrow or other shape drawn on them.',
  pictureFixIntro: 'Do this for each of these pictures:',
  pictureSteps: [
    'In your Word document, right-click the picture and select Copy.',
    'Click on the line below the picture.',
    'On the Home tab, select the arrow under Paste, then Paste Special.',
    'Select Picture (PNG), then OK.',
    'Check the new picture looks the same, then delete the original.'
  ],
  pictureUploadAgain: 'Save your document and upload it again.',
  pictureOthersOne: 'If it still does not upload, do the same for the other pictures in this section.',
  pictureOthersMany: 'If it still does not upload, do the same for the other pictures in these sections.'
})

const PROBLEMS_PAGE_MESSAGES = Object.freeze({
  heading: 'Your guide could not be uploaded',
  uploadAgain: 'Upload your document again',
  help: 'If you still need help, contact the support team.'
})

const CHECKING_MESSAGES = Object.freeze({
  scanning: 'Scanning for viruses',
  readingManifest: 'Checking the manifest',
  checked: 'All documents checked',
  problems: 'There are problems with this upload',
  problemsLabel: 'Problems found',
  rejectedLabel: 'File rejected',
  notUploaded: 'The selected file could not be uploaded. Try again.',
  noFile: 'Select a zip file to upload',
  wrongType: 'The selected file must be a .zip file',
  virus: 'The selected file contains a virus',
  empty: 'The selected file is empty',
  tooLarge: 'The selected file must be 500MB or smaller',
  expired: 'We cannot find this upload',
  expiredDetail: 'It may have expired. Upload the zip file again.',
  expiredLabel: 'Upload not found'
})

const REVIEW_MESSAGES = Object.freeze({
  noneSelected: 'Select at least one guide to publish'
})

const PUBLISHING_MESSAGES = Object.freeze({
  guideChanged: 'Someone changed this guide in the hub after you uploaded the zip file',
  guideAdded: 'Someone added a guide with this SharePoint link to the hub after you uploaded the zip file',
  checkGuide: 'Check the guide in the hub, then upload it again',
  expired: 'The uploaded document has expired',
  uploadAgain: 'Upload it again',
  notStarted: 'Publishing could not be started',
  tryAgain: 'Try again now',
  notSaved: 'The guide could not be saved',
  tryAgainOrHelp: 'Try again now. If this keeps happening, contact the support team',
  notConverted: 'The document could not be converted',
  uploadAgainOrHelp: 'Upload it again. If this keeps happening, contact the support team'
})

export {
  BOOKMARK_MESSAGES,
  CHECKING_MESSAGES,
  CONVERSION_MESSAGES,
  FAILURE_MESSAGES,
  HEADING_BOOKMARK_MESSAGES,
  HUB_MESSAGES,
  METADATA_MESSAGES,
  PIN_MESSAGES,
  PROBLEM_MESSAGES,
  PROBLEMS_PAGE_MESSAGES,
  PUBLISHING_MESSAGES,
  PURPOSE_MESSAGES,
  REFUSAL_MESSAGES,
  REVIEW_MESSAGES,
  SIDE_NAV_MESSAGES,
  UPLOAD_MESSAGES,
  UPLOAD_STEP_MESSAGES
}
