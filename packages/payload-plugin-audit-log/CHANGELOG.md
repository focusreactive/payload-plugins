# @focus-reactive/payload-plugin-audit-log [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-audit-log@2.0.2...@focus-reactive/payload-plugin-audit-log@2.1.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-audit-log [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-audit-log@2.0.1...@focus-reactive/payload-plugin-audit-log@2.0.2) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-audit-log [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-audit-log@2.0.0...@focus-reactive/payload-plugin-audit-log@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-audit-log [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-audit-log@1.0.1...@focus-reactive/payload-plugin-audit-log@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

## @focus-reactive/payload-plugin-audit-log [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-audit-log@1.0.0...@focus-reactive/payload-plugin-audit-log@1.0.1) (2026-11-24)


### Bug Fixes

* **audit-log:** detect failed logins by error class, not minified name ([65c0abf](https://github.com/focusreactive/payload-plugins/commit/65c0abf392d7593d589fbd1f2a90e5e487512dc1))
* **audit-log:** diff a restored version in the locale it was restored in ([28155dc](https://github.com/focusreactive/payload-plugins/commit/28155dc81d18cadf5906da3b2002345fde691641))
* **audit-log:** pair array and block rows by id when diffing ([c09b4ad](https://github.com/focusreactive/payload-plugins/commit/c09b4ad8139bbb0bec2d099a4818022ba18f8f95))
* **audit-log:** report a changed json field by its own path ([f29e3d7](https://github.com/focusreactive/payload-plugins/commit/f29e3d767f7144d2ababce835781d111f81ec3c1))
* **audit-log:** treat populated relations in rich text as unchanged ([b8ea579](https://github.com/focusreactive/payload-plugins/commit/b8ea5795b21e5a93a819122dccb7c7c31304232d))
