/**
 * @readonly
 * @enum {string}
 */
const MIME_TYPES = Object.freeze({
  DOCX: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ICO: 'image/x-icon',
  JPEG: 'image/jpeg',
  JSON: 'application/json',
  JSON_PATCH: 'application/json-patch+json',
  MERGE_PATCH: 'application/merge-patch+json',
  PNG: 'image/png',
  WEBP: 'image/webp',
  ZIP: 'application/zip',
  ZIP_COMPRESSED: 'application/x-zip-compressed'
})

export { MIME_TYPES }
