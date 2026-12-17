# @focus-reactive/payload-plugin-workflows [3.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@3.0.4...@focus-reactive/payload-plugin-workflows@3.1.0) (2026-12-16)


### Features

* **cms:** tidy the Ideal CMS admin, search and content refresh ([#408](https://github.com/focusreactive/payload-plugins/issues/408)) ([0a7a679](https://github.com/focusreactive/payload-plugins/commit/0a7a679891ae6dbc32e00ff5f7c2e534592bd68d))

## @focus-reactive/payload-plugin-workflows [3.0.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@3.0.3...@focus-reactive/payload-plugin-workflows@3.0.4) (2026-12-16)


### Bug Fixes

* **plugins:** keep relative time labels current under React Compiler ([#405](https://github.com/focusreactive/payload-plugins/issues/405)) ([a24277f](https://github.com/focusreactive/payload-plugins/commit/a24277f0a280657318d05f56081a16ee96c3c1d2))

## @focus-reactive/payload-plugin-workflows [3.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@3.0.2...@focus-reactive/payload-plugin-workflows@3.0.3) (2026-12-15)

## @focus-reactive/payload-plugin-workflows [3.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@3.0.1...@focus-reactive/payload-plugin-workflows@3.0.2) (2026-12-10)

## @focus-reactive/payload-plugin-workflows [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@3.0.0...@focus-reactive/payload-plugin-workflows@3.0.1) (2026-12-10)


### Bug Fixes

* **workflows:** show the refusal message in a production build ([#361](https://github.com/focusreactive/payload-plugins/issues/361)) ([bfb2dda](https://github.com/focusreactive/payload-plugins/commit/bfb2dda380070ee1056458362213c302180d3c74))

# @focus-reactive/payload-plugin-workflows [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@2.1.0...@focus-reactive/payload-plugin-workflows@3.0.0) (2026-12-09)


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

# @focus-reactive/payload-plugin-workflows [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@2.0.2...@focus-reactive/payload-plugin-workflows@2.1.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-workflows [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@2.0.1...@focus-reactive/payload-plugin-workflows@2.0.2) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-workflows [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@2.0.0...@focus-reactive/payload-plugin-workflows@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-workflows [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@1.0.1...@focus-reactive/payload-plugin-workflows@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

## @focus-reactive/payload-plugin-workflows [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-workflows@1.0.0...@focus-reactive/payload-plugin-workflows@1.0.1) (2026-12-01)
