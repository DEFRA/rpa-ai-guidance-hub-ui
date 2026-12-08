import { constants as statusCodes } from 'node:http2'
import { within } from '@testing-library/dom'
import nock from 'nock'
import { createServer } from '../../../../../../../src/server/server.js'
import { crumbOf, crumbsOf, postWithCrumb } from '../../../../../helpers/crumb.js'
import { loginAsDevUser } from '../../../../../helpers/login.js'
import { mergeCookies } from '../../../../../helpers/cookies.js'
import { errorSummaryOf, pageOf, summaryValueOf } from '../../../../../helpers/page.js'
import { config } from '../../../../../../../src/config/config.js'
import {
  schemesResponse,
  systemsResponse,
  audiencesResponse
} from '../../../../../../fixtures/guidance-api.js'
import { initiateUploadResponse } from '../../../../../../fixtures/cdp-uploader.js'
import { PURPOSE_MESSAGES } from '../../../../../../fixtures/messages.js'

const GUIDANCE_API_BASE_URL = config.get('guidanceApi.baseUrl')
const CDP_UPLOADER_URL = config.get('cdpUploader.baseUrl')

const PURPOSE_URL = '/create-guidance/upload-guide/metadata/purpose'
const CHECK_ANSWERS_URL = '/create-guidance/upload-guide/metadata/check-answers'

function mockSchemes (times = 1) {
  nock(GUIDANCE_API_BASE_URL).get('/reference/schemes').times(times).reply(statusCodes.HTTP_STATUS_OK, schemesResponse())
}

function mockReferenceOptions (times = 1) {
  nock(GUIDANCE_API_BASE_URL).get('/reference/systems').times(times).reply(statusCodes.HTTP_STATUS_OK, systemsResponse())
  nock(GUIDANCE_API_BASE_URL).get('/reference/audiences').times(times).reply(statusCodes.HTTP_STATUS_OK, audiencesResponse())
}

function validPayload (overrides = {}) {
  return {
    owner: 'owner@example.com',
    goal: 'Explains how to process a claim',
    requirements: 'CRM access and claims training',
    systems: ['crm'],
    audience: ['processor', 'team-leader'],
    ...overrides
  }
}

async function startMigration (server, cookie, uploadId = 'u-purpose') {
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

async function completeGuideDetails (server, cookie) {
  mockSchemes()

  const post = await postWithCrumb(server, {
    url: '/create-guidance/upload-guide/metadata',
    payload: { guideTitle: 'A valid title', versionNumber: '1.0', schemes: ['sustainable-farming-incentive-sfi'] },
    headers: { cookie }
  })

  expect(post.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
  expect(post.headers.location).toBe(PURPOSE_URL)

  return mergeCookies(cookie, post.headers['set-cookie'])
}

async function reachPurposeScreen (server) {
  const devCookie = await loginAsDevUser(server)
  const uploadCookie = await startMigration(server, devCookie)

  return completeGuideDetails(server, uploadCookie)
}

describe('#purposeController Integration', () => {
  let server

  beforeAll(async () => {
    server = await createServer()
    await server.initialize()
    nock.disableNetConnect()
  })

  afterAll(async () => {
    nock.enableNetConnect()
    await server?.stop({ timeout: 0 })
  })

  afterEach(() => {
    nock.cleanAll()
    vi.restoreAllMocks()
  })

  describe('When logged in as a dev user', () => {
    test('GET redirects to /create-guidance/upload-guide if no session upload', async () => {
      const cookie = await loginAsDevUser(server)

      const response = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/create-guidance/upload-guide')
    })

    test('GET redirects to the guide details form if its answers are missing', async () => {
      const devCookie = await loginAsDevUser(server)
      const cookie = await startMigration(server, devCookie)

      const response = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/create-guidance/upload-guide/metadata')
    })

    test('GET renders the form with reference options once the guide details are complete', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions()

      const response = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      const page = pageOf(response.payload)
      const owner = page.getByLabelText('Owner email')
      const goal = page.getByLabelText('What is the purpose of this guidance?')
      const systems = page.getByRole('group', { name: 'What systems will you use?' })
      const audience = page.getByRole('group', { name: 'Who is this guidance for?' })
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(page.getByRole('heading', { level: 1, name: 'Owner and purpose' })).toBeInTheDocument()
      expect(owner).toHaveAccessibleDescription('The email address of who approves and publishes this guide')
      expect(goal.closest('.govuk-character-count')).toHaveAttribute('data-maxlength', '200')
      expect(goal).toHaveAccessibleDescription('You can enter up to 200 characters Provide a brief overview of what this guidance covers and when it should be used.')
      expect(page.getByLabelText('Required knowledge and training')).toBeInTheDocument()
      expect(systems).toHaveAccessibleDescription('Select all systems this guidance uses.')
      expect(within(systems).getByRole('checkbox', { name: 'SITI Agri' })).toBeInTheDocument()
      expect(audience).toHaveAccessibleDescription('Select all that apply.')
      expect(within(audience).getByRole('checkbox', { name: 'Team leader' })).toBeInTheDocument()
      expect(within(page.document.body).getByRole('link', { name: 'Back' })).toHaveAttribute('href', '/create-guidance/upload-guide/metadata')
    })

    test('GET turns autocomplete off for the owner email, so it is not marked as the user\'s own email', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions()

      const response = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      expect(pageOf(response.payload).getByLabelText('Owner email')).toHaveAttribute('autocomplete', 'off')
    })

    test('GET titles the page as its heading names it, with no "Error: "', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions()

      const response = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      const page = pageOf(response.payload)
      expect(page.getByRole('heading', { level: 1, name: 'Owner and purpose' })).toBeInTheDocument()
      expect(page.document.title).toBe('Owner and purpose | RPA Guidance Hub')
    })

    test('POST with errors says "Error: " first in the page title, and not in the heading', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions(2)

      const response = await postWithCrumb(server, { url: PURPOSE_URL, payload: {}, headers: { cookie } })

      const page = pageOf(response.payload)
      expect(page.document.title).toBe('Error: Owner and purpose | RPA Guidance Hub')
      expect(page.getByRole('heading', { level: 1, name: 'Owner and purpose' })).toBeInTheDocument()
    })

    test('GET sends the CSRF token', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions()

      const { payload } = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie } })

      expect(crumbsOf(pageOf(payload).document)).toEqual(new Set([crumbOf(cookie)]))
    })

    test('POST with an empty payload re-renders 400 listing every error in page order', async () => {
      const cookie = await reachPurposeScreen(server)

      mockReferenceOptions(2)

      const response = await postWithCrumb(server, { url: PURPOSE_URL, payload: {}, headers: { cookie } })

      const errors = errorSummaryOf(pageOf(response.payload))
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(errors.getByRole('heading', { name: 'There is a problem' })).toBeInTheDocument()
      expect(errors.getAllByRole('link').map((link) => link.textContent.trim())).toEqual([
        PURPOSE_MESSAGES.ownerRequired,
        PURPOSE_MESSAGES.goalRequired,
        PURPOSE_MESSAGES.requirementsRequired,
        PURPOSE_MESSAGES.systemsRequired,
        PURPOSE_MESSAGES.audienceRequired
      ])
    })

    test('POST with an invalid email re-renders 400 keeping the entered values', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions(2)

      const response = await postWithCrumb(server, {
        url: PURPOSE_URL,
        payload: validPayload({ owner: 'not-an-email', systems: 'siti-agri' }),
        headers: { cookie }
      })

      const page = pageOf(response.payload)
      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_BAD_REQUEST)
      expect(errorSummaryOf(page).getByRole('link', { name: PURPOSE_MESSAGES.ownerFormat })).toBeInTheDocument()
      expect(page.getByLabelText('Owner email')).toHaveValue('not-an-email')
      expect(page.getByLabelText('What is the purpose of this guidance?')).toHaveValue('Explains how to process a claim')
      expect(page.getByRole('checkbox', { name: 'SITI Agri' })).toBeChecked()
      expect(page.getByRole('checkbox', { name: 'Team leader' })).toBeChecked()
    })

    test('POST with valid answers saves them and redirects to check answers', async () => {
      const cookie = await reachPurposeScreen(server)
      mockReferenceOptions()

      const post = await postWithCrumb(server, { url: PURPOSE_URL, payload: validPayload(), headers: { cookie } })

      expect(post.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(post.headers.location).toBe(CHECK_ANSWERS_URL)

      const savedCookie = mergeCookies(cookie, post.headers['set-cookie'])

      mockSchemes()
      mockReferenceOptions()
      const checkAnswers = await server.inject({ method: 'GET', url: CHECK_ANSWERS_URL, headers: { cookie: savedCookie } })

      const answers = pageOf(checkAnswers.payload)
      expect(checkAnswers.statusCode).toBe(statusCodes.HTTP_STATUS_OK)
      expect(answers.getByRole('heading', { level: 1, name: 'Check the details before you convert' })).toBeInTheDocument()
      expect(summaryValueOf(answers, 'Guidance title')).toHaveTextContent('A valid title')
      expect(summaryValueOf(answers, 'Scheme')).toHaveTextContent('Sustainable Farming Incentive (SFI)')
      expect(summaryValueOf(answers, 'Owner email')).toHaveTextContent('owner@example.com')
      expect(summaryValueOf(answers, 'Systems')).toHaveTextContent('CRM')
      expect(summaryValueOf(answers, 'Who is this guidance for?')).toHaveTextContent('Processor')
      expect(summaryValueOf(answers, 'Who is this guidance for?')).toHaveTextContent('Team leader')

      mockReferenceOptions()
      const purpose = await server.inject({ method: 'GET', url: PURPOSE_URL, headers: { cookie: savedCookie } })

      const purposeAgain = pageOf(purpose.payload)
      expect(purposeAgain.getByLabelText('Owner email')).toHaveValue('owner@example.com')
      expect(purposeAgain.getByRole('checkbox', { name: 'CRM' })).toBeChecked()

      // ...and the guide details, proving the two screens merged into one session object
      mockSchemes()
      const details = await server.inject({ method: 'GET', url: '/create-guidance/upload-guide/metadata', headers: { cookie: savedCookie } })

      expect(pageOf(details.payload).getByLabelText('Guidance title')).toHaveValue('A valid title')
    })

    test('GET check answers redirects to the purpose form if its answers are missing', async () => {
      const cookie = await reachPurposeScreen(server)

      mockSchemes()
      mockReferenceOptions()

      const response = await server.inject({ method: 'GET', url: CHECK_ANSWERS_URL, headers: { cookie } })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe(PURPOSE_URL)
    })
  })

  describe('When not logged in', () => {
    test('GET redirects to /', async () => {
      const response = await server.inject({ method: 'GET', url: PURPOSE_URL })

      expect(response.statusCode).toBe(statusCodes.HTTP_STATUS_FOUND)
      expect(response.headers.location).toBe('/')
    })
  })
})
