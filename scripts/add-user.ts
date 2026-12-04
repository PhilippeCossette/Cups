/**
 * Gives someone access to a café's dashboard.
 *
 *   npm run admin:add-user -- --cafe sacre-coeur --email owner@example.com --role owner
 *   npm run admin:add-user -- --cafe sacre-coeur --email barista@example.com --role staff --name "Léa"
 *
 * The first person added to a café must be its owner (that creates the café's
 * organization). A new account gets a temporary password, printed ONCE here.
 */
import { parseArgs } from 'node:util'
import { closeDb } from '../src/server/db/index.ts'
import { addUserToCafe, AdminError } from '../src/server/admin.ts'

const { values } = parseArgs({
  options: {
    cafe: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', default: 'staff' },
    name: { type: 'string' },
  },
})

async function main() {
  if (!values.cafe || !values.email) {
    console.error('Usage: npm run admin:add-user -- --cafe <slug> --email <email> --role owner|staff [--name "Name"]')
    process.exitCode = 1
    return
  }
  if (values.role !== 'owner' && values.role !== 'staff') {
    console.error('--role must be "owner" or "staff"')
    process.exitCode = 1
    return
  }

  try {
    const result = await addUserToCafe({
      cafeSlug: values.cafe,
      email: values.email,
      role: values.role,
      name: values.name,
    })
    console.log(`\n✅ ${result.email} is now ${result.role} at ${result.cafeSlug}.`)
    if (result.temporaryPassword) {
      console.log(`   Temporary password (shown once, give it to them privately):`)
      console.log(`   ${result.temporaryPassword}\n`)
    } else {
      console.log('   (Existing account: their password did not change.)\n')
    }
  } catch (error) {
    if (error instanceof AdminError) {
      console.error(`\n❌ ${error.message}\n`)
      process.exitCode = 1
    } else {
      throw error
    }
  }
}

try {
  await main()
} finally {
  await closeDb()
}
