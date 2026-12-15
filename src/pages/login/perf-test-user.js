import { ROLES } from '../../constants/roles.js'

const email = 'perf-test@example.com'

// The user the perf test suite signs in as on CDP perf-test. A tenant no
// Entra sign-in can have, so the hub keeps it apart from real users.
const perfTestUser = {
  id: 'perf-test-user',
  tenantId: 'perf-test',
  email,
  displayName: 'Perf Test User',
  name: { familyName: 'User', givenName: 'Perf Test' },
  emails: [{ value: email }],
  mail: email,
  mailNickname: 'perf-test',
  givenName: 'Perf Test',
  surname: 'User',
  userPrincipalName: email,
  roles: [ROLES.VIEWER, ROLES.EDITOR, ROLES.ADMIN]
}

export { perfTestUser }
