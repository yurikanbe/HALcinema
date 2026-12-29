// ロールと設備のサンプルを入れる（-- --reset で設備を入れ直す。ロールは同じ名前があれば変えない）
const { PrismaClient } = require('@prisma/client');
const { seedFacilities, seedStaffRoles } = require('./adminSamples');

const prisma = new PrismaClient();

/** ロールと設備のサンプルを入れ、ロールのない運営スタッフに標準スタッフを割り当てる */
async function main() {
  const reset = process.argv.includes('--reset');
  const roles = await seedStaffRoles(prisma);
  const assigned = await prisma.user.updateMany({ where: { role: 'STAFF', staffRoleId: null }, data: { staffRoleId: roles.get('標準スタッフ') } });
  const facilities = await seedFacilities(prisma, { reset });
  console.log('Admin samples:', { roles: roles.size, staffAssigned: assigned.count, facilitiesCreated: facilities });
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
