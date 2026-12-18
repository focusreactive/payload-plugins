## @focus-reactive/payload-plugin-scheduling [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@3.0.0...@focus-reactive/payload-plugin-scheduling@3.0.1) (2026-12-10)

# @focus-reactive/payload-plugin-scheduling [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@2.2.0...@focus-reactive/payload-plugin-scheduling@3.0.0) (2026-12-09)


### Features

* MCP tools and agent skills for every guarded plugin ([#318](https://github.com/focusreactive/payload-plugins/issues/318)) ([d9d1151](https://github.com/focusreactive/payload-plugins/commit/d9d1151464a66a6d4855bd746e00390c9c03b143))


### BREAKING CHANGES

* over MCP a plugin capability now needs an `mcp` grant in
the access policy entry of that plugin, next to the panel gate. Without it
every MCP call for that capability is refused, including
`workflowMcpTools()` and plugin hooks reached through Payload's own
collection tools. Add `mcp: "all"` (or a gate per capability) to each
plugin entry in the policy file and pass it to the plugin.


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 1.0.0

# @focus-reactive/payload-plugin-scheduling [2.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@2.1.1...@focus-reactive/payload-plugin-scheduling@2.2.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-scheduling [2.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@2.1.0...@focus-reactive/payload-plugin-scheduling@2.1.1) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

# @focus-reactive/payload-plugin-scheduling [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@2.0.1...@focus-reactive/payload-plugin-scheduling@2.1.0) (2026-12-07)


### Features

* **scheduling:** let idle cron calls leave the database asleep ([71b22b8](https://github.com/focusreactive/payload-plugins/commit/71b22b84749e6b41bb5a1abdddef91b7a25954d8)), closes [#289](https://github.com/focusreactive/payload-plugins/issues/289)

## @focus-reactive/payload-plugin-scheduling [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@2.0.0...@focus-reactive/payload-plugin-scheduling@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-scheduling [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@1.3.0...@focus-reactive/payload-plugin-scheduling@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

# @focus-reactive/payload-plugin-scheduling [1.3.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@1.2.0...@focus-reactive/payload-plugin-scheduling@1.3.0) (2026-06-18)


### Features

* **scheduling:** validate required secret and warn-disable when unset ([27b54ae](https://github.com/focusreactive/payload-plugins/commit/27b54aef083a4d6f74e3e85c9cca930c43a1ca56))


### Reverts

* **format:** undo ultracite mass reformat on existing plugins ([d608685](https://github.com/focusreactive/payload-plugins/commit/d6086859295f006db109fa07acf2020652713a39)), closes [#12](https://github.com/focusreactive/payload-plugins/issues/12)

# @focus-reactive/payload-plugin-scheduling [1.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@1.1.0...@focus-reactive/payload-plugin-scheduling@1.2.0) (2026-04-30)


### Features

* **payload-plugin-scheduling:** add time granularity config ([ca55edf](https://github.com/focusreactive/payload-plugins/commit/ca55edff2116f933682e12e5535e8e6090d88f0a))

# @focus-reactive/payload-plugin-scheduling [1.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@1.0.1...@focus-reactive/payload-plugin-scheduling@1.1.0) (2026-03-31)


### Bug Fixes

* **payload-plugin-scheduling:** remove redundant isolatedModules from tsconfig ([ade8116](https://github.com/focusreactive/payload-plugins/commit/ade81164be3529d0622bb01eb93979b4e235913b))
* remove redundant isolatedModules and align [@types](https://github.com/types) versions ([96ebfc7](https://github.com/focusreactive/payload-plugins/commit/96ebfc770c4668a3c52f85206b72754d42d38817))


### Features

* **payload-plugin-scheduling:** pin dependency versions ([5c243cf](https://github.com/focusreactive/payload-plugins/commit/5c243cf8d88ad05328d40c0f9937bf901e836dde))

## @focus-reactive/payload-plugin-scheduling [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-scheduling@1.0.0...@focus-reactive/payload-plugin-scheduling@1.0.1) (2026-03-18)

# @focus-reactive/payload-plugin-scheduling 1.0.0 (2026-03-18)
