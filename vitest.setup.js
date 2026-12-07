process.env.SESSION_COOKIE_PASSWORD = 'the-password-must-be-at-least-32-characters-long'
process.env.REDIS_USERNAME = 'user'
process.env.REDIS_PASSWORD = 'pass'
process.env.AUTH_PROVIDER = 'local'
process.env.DEV_USER_ROLES = 'Hub.Viewer,Hub.Editor'
// Tests run with Hub.Viewer enforcement on; the off path is tested explicitly
process.env.AUTH_ENFORCE_ROLES = 'true'
process.env.ENTRA_TENANT_ID = 'fake-tenant-id'
process.env.ENTRA_CLIENT_ID = 'fake-client-id'
process.env.ENTRA_CLIENT_SECRET = 'fake-client-secret'
process.env.ENTRA_REDIRECT_HOST = 'http://localhost:3000'
process.env.GUIDANCE_API_BASE_URL = 'http://localhost:3001'
process.env.SEARCH_API_BASE_URL = 'http://localhost:3002'
process.env.CDP_UPLOADER_BASE_URL = 'http://cdp-uploader.test'
process.env.SOURCE_DOCS_S3_BUCKET = 'rpa-ai-guidance-hub-source-docs'
// Metrics go to stdout, not to a CloudWatch agent. Read once, when the
// metrics library loads, so it is set here, before anything imports it.
process.env.AWS_EMF_ENVIRONMENT = 'Local'

import { afterEach, vi } from 'vitest'
// Matchers that say, when they fail, what an element was expected to have.
import '@testing-library/jest-dom/vitest'
// A form's repeated field, in the order it sends it, which jest-dom compares as a set.
import './tests/integration/helpers/form-matchers.js'
import { sendCrumbWithPosts } from './tests/integration/helpers/send-crumb.js'

// Posts a test makes carry the crumb cookie's token, as a form would.
sendCrumbWithPosts()

afterEach(() => {
  vi.clearAllMocks()
})
