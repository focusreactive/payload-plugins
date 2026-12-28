import * as migration_20260805_190027_initial from './20260805_190027_initial';
import * as migration_20261203_092652_user_roles from './20261203_092652_user_roles';
import * as migration_20261228_124922_payload_3_97 from './20261228_124922_payload_3_97';

export const migrations = [
  {
    up: migration_20260805_190027_initial.up,
    down: migration_20260805_190027_initial.down,
    name: '20260805_190027_initial',
  },
  {
    up: migration_20261203_092652_user_roles.up,
    down: migration_20261203_092652_user_roles.down,
    name: '20261203_092652_user_roles',
  },
  {
    up: migration_20261228_124922_payload_3_97.up,
    down: migration_20261228_124922_payload_3_97.down,
    name: '20261228_124922_payload_3_97'
  },
];
