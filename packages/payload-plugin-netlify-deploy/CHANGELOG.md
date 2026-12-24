## @focus-reactive/payload-plugin-netlify-deploy [3.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@3.0.1...@focus-reactive/payload-plugin-netlify-deploy@3.0.2) (2026-12-16)

## @focus-reactive/payload-plugin-netlify-deploy [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@3.0.0...@focus-reactive/payload-plugin-netlify-deploy@3.0.1) (2026-12-15)

# @focus-reactive/payload-plugin-netlify-deploy [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@2.1.0...@focus-reactive/payload-plugin-netlify-deploy@3.0.0) (2026-12-09)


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

# @focus-reactive/payload-plugin-netlify-deploy [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@2.0.2...@focus-reactive/payload-plugin-netlify-deploy@2.1.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-netlify-deploy [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@2.0.1...@focus-reactive/payload-plugin-netlify-deploy@2.0.2) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-netlify-deploy [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@2.0.0...@focus-reactive/payload-plugin-netlify-deploy@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-netlify-deploy [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@1.1.1...@focus-reactive/payload-plugin-netlify-deploy@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

## @focus-reactive/payload-plugin-netlify-deploy [1.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@1.1.0...@focus-reactive/payload-plugin-netlify-deploy@1.1.1) (2026-10-28)


### Bug Fixes

* the deploy button says Deploy, so it is not mistaken for Payload's Publish ([#218](https://github.com/focusreactive/payload-plugins/issues/218)) ([9a7e9df](https://github.com/focusreactive/payload-plugins/commit/9a7e9df3f8afba5f5c6244ff459a6d98fe82cad6))

# @focus-reactive/payload-plugin-netlify-deploy [1.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@1.0.1...@focus-reactive/payload-plugin-netlify-deploy@1.1.0) (2026-09-29)


### Features

* **netlify-deploy:** show who built, cancel for real and build again from a preview ([4b8b1ff](https://github.com/focusreactive/payload-plugins/commit/4b8b1ffac8693a92e04b4dcd10ce271d146798d7))

## @focus-reactive/payload-plugin-netlify-deploy [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-netlify-deploy@1.0.0...@focus-reactive/payload-plugin-netlify-deploy@1.0.1) (2026-09-28)
