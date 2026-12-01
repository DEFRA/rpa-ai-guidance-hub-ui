import { ROLES } from '../../constants/roles.js'

// The user the perf test suite signs in as on CDP perf-test. A tenant no
// Entra sign-in can have, so the hub keeps it apart from real users.
const perfTestUser = {
  id: 'perf-test-user',
  tenantId: 'perf-test',
  email: 'perf-test@example.com',
  displayName: 'Perf Test User',
  name: { familyName: 'User', givenName: 'Perf Test' },
  emails: [{ value: 'perf-test@example.com' }],
  mail: 'perf-test@example.com',
  mailNickname: 'perf-test',
  givenName: 'Perf Test',
  surname: 'User',
  userPrincipalName: 'perf-test@example.com',
  roles: [ROLES.VIEWER, ROLES.EDITOR, ROLES.ADMIN]
}

export { perfTestUser }
