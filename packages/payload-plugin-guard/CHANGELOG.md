# @focus-reactive/payload-plugin-guard [1.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-guard@0.2.0...@focus-reactive/payload-plugin-guard@1.0.0) (2026-12-09)


### Features

* MCP tools and agent skills for every guarded plugin ([#318](https://github.com/focusreactive/payload-plugins/issues/318)) ([d9d1151](https://github.com/focusreactive/payload-plugins/commit/d9d1151464a66a6d4855bd746e00390c9c03b143))


### BREAKING CHANGES

* over MCP a plugin capability now needs an `mcp` grant in
the access policy entry of that plugin, next to the panel gate. Without it
every MCP call for that capability is refused, including
`workflowMcpTools()` and plugin hooks reached through Payload's own
collection tools. Add `mcp: "all"` (or a gate per capability) to each
plugin entry in the policy file and pass it to the plugin.

# @focus-reactive/payload-plugin-guard [0.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-guard@0.1.2...@focus-reactive/payload-plugin-guard@0.2.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))

## @focus-reactive/payload-plugin-guard [0.1.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-guard@0.1.1...@focus-reactive/payload-plugin-guard@0.1.2) (2026-12-07)

## @focus-reactive/payload-plugin-guard [0.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-guard@0.1.0...@focus-reactive/payload-plugin-guard@0.1.1) (2026-12-04)
