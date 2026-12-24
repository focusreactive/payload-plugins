## @focus-reactive/payload-plugin-comments [3.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@3.0.2...@focus-reactive/payload-plugin-comments@3.0.3) (2026-12-23)


### Bug Fixes

* **comments,seo,analytics,presets:** load the published ESM in Node ([#412](https://github.com/focusreactive/payload-plugins/issues/412)) ([e9d5f6b](https://github.com/focusreactive/payload-plugins/commit/e9d5f6b0b5e5b162b75fd1af4b16902305097903))
* **deps:** clear the new domutils and parse5 advisories in the dependency audit ([#415](https://github.com/focusreactive/payload-plugins/issues/415)) ([8b479d1](https://github.com/focusreactive/payload-plugins/commit/8b479d1e7efa43c07251ffd62ed84115b8b8034e))

## @focus-reactive/payload-plugin-comments [3.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@3.0.1...@focus-reactive/payload-plugin-comments@3.0.2) (2026-12-16)


### Bug Fixes

* **plugins:** keep relative time labels current under React Compiler ([#405](https://github.com/focusreactive/payload-plugins/issues/405)) ([a24277f](https://github.com/focusreactive/payload-plugins/commit/a24277f0a280657318d05f56081a16ee96c3c1d2))

## @focus-reactive/payload-plugin-comments [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@3.0.0...@focus-reactive/payload-plugin-comments@3.0.1) (2026-12-10)

# @focus-reactive/payload-plugin-comments [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@2.1.0...@focus-reactive/payload-plugin-comments@3.0.0) (2026-12-09)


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

# @focus-reactive/payload-plugin-comments [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@2.0.2...@focus-reactive/payload-plugin-comments@2.1.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

## @focus-reactive/payload-plugin-comments [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@2.0.1...@focus-reactive/payload-plugin-comments@2.0.2) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-comments [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@2.0.0...@focus-reactive/payload-plugin-comments@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-comments [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.12.1...@focus-reactive/payload-plugin-comments@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

## @focus-reactive/payload-plugin-comments [1.12.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.12.0...@focus-reactive/payload-plugin-comments@1.12.1) (2026-12-02)


### Bug Fixes

* **comments:** allow only admin-collection users on the comments collections ([c14c062](https://github.com/focusreactive/payload-plugins/commit/c14c0620225bed6e9c252619e8f6a6f0aba1c1b6))
* **comments:** read document titles only for collections with a title field ([a50b3af](https://github.com/focusreactive/payload-plugins/commit/a50b3affc8eff3ef4d353481901b7a2e8f18d6c5))
* **comments:** restrict title and field-label lookups to configured collections ([f3c965d](https://github.com/focusreactive/payload-plugins/commit/f3c965dff22c79753d1b17e000a6809cd62acded))
* **comments:** return only the id from the delete endpoint ([ebcdced](https://github.com/focusreactive/payload-plugins/commit/ebcdcedf13ed6cdf26fc4b6706857421fd201c08))
* **comments:** send comment users as id and display name only ([5df9c2c](https://github.com/focusreactive/payload-plugins/commit/5df9c2c05f6492057c86a3536eacdb2dc3c41108))

# @focus-reactive/payload-plugin-comments [1.12.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.11.3...@focus-reactive/payload-plugin-comments@1.12.0) (2026-11-17)


### Features

* **comments:** show every thread by default and group them as field cards ([1783884](https://github.com/focusreactive/payload-plugins/commit/17838848026d5c5286c3b2233b5748718085bc9b))

## @focus-reactive/payload-plugin-comments [1.11.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.11.2...@focus-reactive/payload-plugin-comments@1.11.3) (2026-10-12)


### Bug Fixes

* **comments:** keep comments of deleted users and allow deleting such users ([8dbf4f0](https://github.com/focusreactive/payload-plugins/commit/8dbf4f0e7c717ada051c1fb1e721a8ea532fcd8a))

## @focus-reactive/payload-plugin-comments [1.11.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.11.1...@focus-reactive/payload-plugin-comments@1.11.2) (2026-10-06)


### Bug Fixes

* **comments:** serve plugin data through Payload endpoints instead of server actions ([79dd826](https://github.com/focusreactive/payload-plugins/commit/79dd8263178a765f249d29a991102519afe13ec5))
* **comments:** serve plugin data through Payload endpoints instead of server actions ([a6df029](https://github.com/focusreactive/payload-plugins/commit/a6df029e8a4c2fee12298d7f4fbdbc1ef406b244))

## @focus-reactive/payload-plugin-comments [1.11.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.11.0...@focus-reactive/payload-plugin-comments@1.11.1) (2026-07-04)


### Bug Fixes

* **comments:** compile styles with frcomments prefix to isolate from consumer css ([edc01cc](https://github.com/focusreactive/payload-plugins/commit/edc01cc472331238a073704cf149e17d93e09236))

# @focus-reactive/payload-plugin-comments [1.11.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.10.0...@focus-reactive/payload-plugin-comments@1.11.0) (2026-06-28)


### Features

* **comments:** set initCollapsed prop to true for mentions field ([f944250](https://github.com/focusreactive/payload-plugins/commit/f944250a6a79eed118f9a3580e6440c9e7f9bbc8))

# @focus-reactive/payload-plugin-comments [1.10.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.9.0...@focus-reactive/payload-plugin-comments@1.10.0) (2026-06-18)


### Features

* **comments:** disable mention emails with a warning when RESEND env is unset ([67a3501](https://github.com/focusreactive/payload-plugins/commit/67a35017a3b8c714ba17a2ad5147109448f26c87))

# @focus-reactive/payload-plugin-comments [1.9.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.8.1...@focus-reactive/payload-plugin-comments@1.9.0) (2026-06-17)


### Bug Fixes

* **comments:** allow deleting comments that have been read ([a1162c5](https://github.com/focusreactive/payload-plugins/commit/a1162c53aecced227324c492309fc3d32389ba1e))
* **comments:** keep page scroll locked after delete confirm modal closes ([0bb62b3](https://github.com/focusreactive/payload-plugins/commit/0bb62b3243b40c230893313d450ff0564e4be9a9))


### Features

* **comments:** improve mention dropdown positioning, dismissal, and styling ([e38b738](https://github.com/focusreactive/payload-plugins/commit/e38b7388c26b738378755df0a2b77d208b49d196))

## @focus-reactive/payload-plugin-comments [1.8.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.8.0...@focus-reactive/payload-plugin-comments@1.8.1) (2026-06-16)


### Bug Fixes

* **comments:** use tsc instead of tsgo to fix release build ([8374edd](https://github.com/focusreactive/payload-plugins/commit/8374edda4c90cf280b80b8bd73103392a6305433))

# @focus-reactive/payload-plugin-comments [1.8.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.7.0...@focus-reactive/payload-plugin-comments@1.8.0) (2026-05-25)


### Features

* **cms:** import payload CMS app from cms-kit into monorepo ([f1a423c](https://github.com/focusreactive/payload-plugins/commit/f1a423c65ae39bdeb1e47702637c1cb4b92415e5))


### Reverts

* **format:** undo ultracite mass reformat on existing plugins ([d608685](https://github.com/focusreactive/payload-plugins/commit/d6086859295f006db109fa07acf2020652713a39)), closes [#12](https://github.com/focusreactive/payload-plugins/issues/12)

# @focus-reactive/payload-plugin-comments [1.7.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.6.3...@focus-reactive/payload-plugin-comments@1.7.0) (2026-05-19)


### Bug Fixes

* **comments:** replace useQueryClient with useCommentsQueryClient in mutations and queries to avoid using query providers injected by other plugins ([df663da](https://github.com/focusreactive/payload-plugins/commit/df663daa6a320bb01b00691c3fa59e72f48f5551))


### Features

* **comments:** add comment reads service functionality and internal plugin config ([03717de](https://github.com/focusreactive/payload-plugins/commit/03717deab6f3ec06237078a988b51aac0f8ca4a1))
* **comments:** add comment reads UI and client API ([ef6c54e](https://github.com/focusreactive/payload-plugins/commit/ef6c54e7cb8bc2512e2ccbca7f869c266b2ccc13))

## @focus-reactive/payload-plugin-comments [1.6.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.6.2...@focus-reactive/payload-plugin-comments@1.6.3) (2026-05-11)


### Bug Fixes

* **comments:** allow deleting mentioned users by snapshotting display name ([8a5219d](https://github.com/focusreactive/payload-plugins/commit/8a5219d0d4982f044256b0423e2120428d4657a3))

## @focus-reactive/payload-plugin-comments [1.6.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.6.1...@focus-reactive/payload-plugin-comments@1.6.2) (2026-04-30)


### Bug Fixes

* tests ([85a3be1](https://github.com/focusreactive/payload-plugins/commit/85a3be192a2877c22cdeb4776f2456d9dd2f5eee))

## @focus-reactive/payload-plugin-comments [1.6.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.6.0...@focus-reactive/payload-plugin-comments@1.6.1) (2026-04-22)


### Bug Fixes

* **payload-plugin-comments:** use payload field label component as a custom field comment label ([e27549f](https://github.com/focusreactive/payload-plugins/commit/e27549f11242c1238ffc434e67e2b0c37562292b))

# @focus-reactive/payload-plugin-comments [1.6.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.5.0...@focus-reactive/payload-plugin-comments@1.6.0) (2026-03-31)


### Bug Fixes

* remove redundant isolatedModules and align [@types](https://github.com/types) versions ([96ebfc7](https://github.com/focusreactive/payload-plugins/commit/96ebfc770c4668a3c52f85206b72754d42d38817))


### Features

* **payload-plugin-comments:** pin dependency versions and remove prepare script ([9699799](https://github.com/focusreactive/payload-plugins/commit/96997998fe0f17572082f60f679affb596ac9e4b))

# @focus-reactive/payload-plugin-comments [1.5.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.4.0...@focus-reactive/payload-plugin-comments@1.5.0) (2026-03-28)


### Features

* **payload-plugin-comments:** add confirmation modal on delete comment ([c6e5296](https://github.com/focusreactive/payload-plugins/commit/c6e52964450d7f831bb1211056ea1c4cf4f4bf9e))
* **payload-plugin-comments:** add filters ([87155c9](https://github.com/focusreactive/payload-plugins/commit/87155c9eb9bb26de776f6b921c4396766f1bcbd1))
* **payload-plugin-comments:** add toast message on comment resolved if show resolved filter is false ([b607140](https://github.com/focusreactive/payload-plugins/commit/b60714070d0fc08415d78223db469a996757b077))
* **payload-plugin-comments:** show comments count in field comment labels according to filters ([19c7c0d](https://github.com/focusreactive/payload-plugins/commit/19c7c0d6d0c0efd3f3e0b4a787a91566c4b0689f))
* **payload-plugin-comments:** show empty state message in global view based on active filters ([c5f1b82](https://github.com/focusreactive/payload-plugins/commit/c5f1b8210bf0a0ebf121fe504485f533157cf4d4))

# @focus-reactive/payload-plugin-comments [1.4.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.3.0...@focus-reactive/payload-plugin-comments@1.4.0) (2026-03-24)


### Features

* **payload-plugin-comments:** import css styles internally inside the plugin ([d54bf4c](https://github.com/focusreactive/payload-plugins/commit/d54bf4cb586903ea078a0932dcde6b70bf3d49bb))

# @focus-reactive/payload-plugin-comments [1.3.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.2.0...@focus-reactive/payload-plugin-comments@1.3.0) (2026-03-24)


### Bug Fixes

* **payload-plugin-comments:** scroll to the bottom of the collapsible group ([6c35928](https://github.com/focusreactive/payload-plugins/commit/6c35928f2686468d32f67a209453f189c8e8d4ff))


### Features

* **payload-plugin-comments:** filter all comments by locale ([8d5123f](https://github.com/focusreactive/payload-plugins/commit/8d5123f7c17d29a9cb28822333341a8703aadab9))

# @focus-reactive/payload-plugin-comments [1.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.1.1...@focus-reactive/payload-plugin-comments@1.2.0) (2026-03-24)


### Bug Fixes

* **payload-plugin-comments:** consider the count of all comments for the field ([73ca933](https://github.com/focusreactive/payload-plugins/commit/73ca9336e77a8a50f3f6f1d9bcc35f1f3de86a8d))
* **payload-plugin-comments:** fetch comments data on mount of components that use this data ([e651b95](https://github.com/focusreactive/payload-plugins/commit/e651b95316d7aea2f3ef9330a6d006fdd2a78eb8))
* **payload-plugin-comments:** hide white blur bg under the comments drawer ([5174845](https://github.com/focusreactive/payload-plugins/commit/517484579a8eb6800d1c16e5e5edaf9d3cf6222f))
* **payload-plugin-comments:** make the default focus animation seamless ([65be36c](https://github.com/focusreactive/payload-plugins/commit/65be36cd474576efdb178c1f88cbdc600dc07569))
* **payload-plugin-comments:** open CollapsibleGroup on add comment button click ([b421dfc](https://github.com/focusreactive/payload-plugins/commit/b421dfcd269bf7723fe892ae3cf6a87822c658b8))
* **payload-plugin-comments:** prevent text overflow in CommentEditor and CommentItem ([33c2d04](https://github.com/focusreactive/payload-plugins/commit/33c2d0459560931277fad4ab1446dc19d20cdca3))
* **payload-plugin-comments:** remove filter ([7f8cd5a](https://github.com/focusreactive/payload-plugins/commit/7f8cd5acea11dcf66b263344e1d3c5b6b30f3b20))
* **payload-plugin-comments:** remove no comments fallback from general group ([d3f8037](https://github.com/focusreactive/payload-plugins/commit/d3f80376618ece076c0cfa8bf71f20a1e6b062a0))
* **payload-plugin-comments:** show header in drawer at the highest layer ([b7670be](https://github.com/focusreactive/payload-plugins/commit/b7670be6788effd8e8103879570ce17c687c11f2))
* **payload-plugin-comments:** truncate long username in comment ([c8dea67](https://github.com/focusreactive/payload-plugins/commit/c8dea67258fa4fc923b30cf8e5daf16d0a882038))


### Features

* **payload-plugin-comments:** change icon to bell for CommentsHeaderButton ([34fcfda](https://github.com/focusreactive/payload-plugins/commit/34fcfda3cface827f0666d8511538c739bc74ea7))
* **payload-plugin-comments:** cross out resolved comment ([9ff8945](https://github.com/focusreactive/payload-plugins/commit/9ff89453de15922f16a814d56e1730d1cec1aaba))
* **payload-plugin-comments:** open drawer on add comment button click in FieldCommentLabel ([597332e](https://github.com/focusreactive/payload-plugins/commit/597332e349335bf6d9ede232a8ef46346efec9f5))
* **payload-plugin-comments:** reorganize data manipulation structure ([c0a7a07](https://github.com/focusreactive/payload-plugins/commit/c0a7a07c23bb07475fdfab303805e95c73f13e91))

## @focus-reactive/payload-plugin-comments [1.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.1.0...@focus-reactive/payload-plugin-comments@1.1.1) (2026-03-22)


### Bug Fixes

* **payload-plugin-comments:** remove auto focus from CommentEditor ([4439e83](https://github.com/focusreactive/payload-plugins/commit/4439e831699568845289a3dc138936cd276c4607))

# @focus-reactive/payload-plugin-comments [1.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.0.3...@focus-reactive/payload-plugin-comments@1.1.0) (2026-03-22)


### Features

* **payload-plugin-comments:** add on click listeners directly to action panel in CommentEditor to prevent native payload popup event handle ([ad6de01](https://github.com/focusreactive/payload-plugins/commit/ad6de013a3c6c0ee9768105c01870a4b9b68d321))

## @focus-reactive/payload-plugin-comments [1.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.0.1...@focus-reactive/payload-plugin-comments@1.0.2) (2026-03-18)

## @focus-reactive/payload-plugin-comments [1.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-comments@1.0.0...@focus-reactive/payload-plugin-comments@1.0.1) (2026-03-18)

# @focus-reactive/payload-plugin-comments 1.0.0 (2026-03-18)


### Bug Fixes

* **payload-plugin-comments:** add usernameFieldPath to sendMentionEmails ([9df90bb](https://github.com/focusreactive/payload-plugins/commit/9df90bb22d96de8672d7f79a296091d5b6e628c8))
* **payload-plugin-comments:** display general document comments by default ([281bcb1](https://github.com/focusreactive/payload-plugins/commit/281bcb1f1be8988b883df06c712954ceaca8cd77))
* **payload-plugin-comments:** focus mention options on keyboard ([3a7919c](https://github.com/focusreactive/payload-plugins/commit/3a7919c3d8f413df01fa1598782d4b20b8a3609f))
* **payload-plugin-comments:** group comments globally with a single return; add global slug to AddCommentForm ([b0320fa](https://github.com/focusreactive/payload-plugins/commit/b0320fa47fb452ac3ad1b8105b0ec5aa9216f457))
* **payload-plugin-comments:** hide field comment buttons on create and excluded admin routes ([d948f67](https://github.com/focusreactive/payload-plugins/commit/d948f675291874e44727d1387c1edab367090818))
* **payload-plugin-comments:** resolve field labels in document mode ([242d8cb](https://github.com/focusreactive/payload-plugins/commit/242d8cb8ff71b31d0406cfa6525f980fc3ff6412))
* **payload-plugin-comments:** split types into separate domain files ([05da488](https://github.com/focusreactive/payload-plugins/commit/05da48841fceb9849889e3f0242cd047357442c0))
* **payload-plugin-comments:** support username detection by usernameFieldPath everywhere ([e4d1ba2](https://github.com/focusreactive/payload-plugins/commit/e4d1ba237b975743f2daeb98942f2a66c073aa1d))
* **payload-plugin-comments:** sync comments data in GlobalCommentsLoader ([bbe1659](https://github.com/focusreactive/payload-plugins/commit/bbe1659f1d210f5f44978192b57db87b8ed2ffd2))
* **payload-plugin-comments:** update Payload packages versions ([660f5fe](https://github.com/focusreactive/payload-plugins/commit/660f5fe3fde98fa2500176d5fc1dc4b158b1015f))


### Features

* **/payload-plugin-comments:** fetch mentionable users considering usernameFieldPath ([0ddd42b](https://github.com/focusreactive/payload-plugins/commit/0ddd42b30239f0f9e1e1f51619c5d4d7340f5a76))
* **payload-plugin-comments:** add comments for globals ([ed252f9](https://github.com/focusreactive/payload-plugins/commit/ed252f9617a86d835bd089e641caa9d3b7901332))
* **payload-plugin-comments:** add overlay to CommentsDrawer ([d7c2e26](https://github.com/focusreactive/payload-plugins/commit/d7c2e2602ea102451ebe0508b119cffb26c660b4))
* **payload-plugin-comments:** add tools panel to CommentItem ([178def9](https://github.com/focusreactive/payload-plugins/commit/178def988c69058c67af2a9b94ac5e08c834d684))
* **payload-plugin-comments:** cerate resolveUserName utility ([b57a1c7](https://github.com/focusreactive/payload-plugins/commit/b57a1c72c2f64450e6fe0d286b95ae19d3a997dc))
* **payload-plugin-comments:** format createdAt label to relative date ([9d68ccf](https://github.com/focusreactive/payload-plugins/commit/9d68ccf024c271ac90b88995594e9e3ac17509f8))
* **payload-plugin-comments:** set up plugin ([ac12a2f](https://github.com/focusreactive/payload-plugins/commit/ac12a2ff1b87ed42d2110aea38d698f28860dd3b))
* **payload-plugin-comments:** style AddCommentPopup component ([bf40c26](https://github.com/focusreactive/payload-plugins/commit/bf40c26df11f8799d5c817c98f2a1714619597e5))
* **payload-plugin-comments:** style CollapsibleGroup component ([0c4a785](https://github.com/focusreactive/payload-plugins/commit/0c4a78551757aacc142cd8f7d0f7ead4d82dd784))
* **payload-plugin-comments:** style CommentsDrawer header ([e83f3e7](https://github.com/focusreactive/payload-plugins/commit/e83f3e7e1132623fe6a68dd8de5dfe0243703437))
* **payload-plugin-comments:** style CommentsEditor component ([b264b03](https://github.com/focusreactive/payload-plugins/commit/b264b038a33fd449786b518e33b074955528685a))
* **payload-plugin-comments:** style CommentsHeaderButton component ([35f677b](https://github.com/focusreactive/payload-plugins/commit/35f677bfbdc0462ccdecb7a59d4ef7648607a10c))
* **payload-plugin-comments:** style MentionDropdown component ([49829eb](https://github.com/focusreactive/payload-plugins/commit/49829ebe77bfe4a28361a483fd590249d3723d4a))
* **payload-plugin-comments:** update CommentItem according to usernameFieldPath ([f34c059](https://github.com/focusreactive/payload-plugins/commit/f34c059c80ca8d955f82fa91a32f53bfae76ab53))

# [1.1.0](https://github.com/focusreactive/payload-plugin-comments/compare/v1.0.0...v1.1.0) (2026-03-11)


### Features

* detect plugin base path ([5a9e2ca](https://github.com/focusreactive/payload-plugin-comments/commit/5a9e2ca1faa62786db073d95cd2cc618ca6e5125))

# 1.0.0 (2026-03-11)


### Bug Fixes

* add cancel translation ([3dbfef9](https://github.com/focusreactive/payload-plugin-comments/commit/3dbfef9a5123cd76def54d77c66eb271f88dadc6))
* add placeholder when editor is empty ([4e4234b](https://github.com/focusreactive/payload-plugin-comments/commit/4e4234b470ad1b7b2258843de69d364135281f98))
* add type button with handleSubmit on click ([6d549ff](https://github.com/focusreactive/payload-plugin-comments/commit/6d549ff71d4a0495c65349ef8b6f921b68306c05))
* document LabelFunction guard in getCollectionLabels ([0871ca2](https://github.com/focusreactive/payload-plugin-comments/commit/0871ca200cfbf369916c417aa37c9359f908d348))
* fix detectPluginBasePath ([f9dd81b](https://github.com/focusreactive/payload-plugin-comments/commit/f9dd81bec6fd32985016b7e1d46973cbb642ae30))
* fix js docs ([80c2a6d](https://github.com/focusreactive/payload-plugin-comments/commit/80c2a6d03c4a771dd8a09e0b77399a4e5b49b661))
* fix providers data logic ([f75bd88](https://github.com/focusreactive/payload-plugin-comments/commit/f75bd88c22bdba1033da9081eab10687cd276242))
* remove getting Payload config from [@payload-config](https://github.com/payload-config) external path ([11e65b4](https://github.com/focusreactive/payload-plugin-comments/commit/11e65b45bf4d33bc95e2d5cdc808c5b6653b5f68))
* sort documents and collections by oldest comment like fields sorting ([853bee4](https://github.com/focusreactive/payload-plugin-comments/commit/853bee4c2c655108df216fda2e01447c6a2259f9))
* use lazy initializer for setting isCollapsed for CollapsibleGroup ([59226d3](https://github.com/focusreactive/payload-plugin-comments/commit/59226d381672106d24e42cd8eaa5c11570453eb8))


### Features

* accept locale prop in GlobalCommentsLoader ([5e950f0](https://github.com/focusreactive/payload-plugin-comments/commit/5e950f051866708fd0f633d1c4820dd33bed165a))
* add getCollectionLabels service ([b1ea114](https://github.com/focusreactive/payload-plugin-comments/commit/b1ea1147129155a44cd143b7bb82bdbca241aa60))
* add locale to BaseServiceOptions ([04cfddf](https://github.com/focusreactive/payload-plugin-comments/commit/04cfddf86ea26ca6f3da0949b9f4b849328973f7))
* add resolveCollectionLabel utility ([b34641d](https://github.com/focusreactive/payload-plugin-comments/commit/b34641d8e3cf6e1a0d2fb9051b5c662bdd9e58a6))
* add styles to comments drawer ([3e950c4](https://github.com/focusreactive/payload-plugin-comments/commit/3e950c4a19495cff992d0ece6095e1e6082ec970))
* add translations to all text in UI ([750a386](https://github.com/focusreactive/payload-plugin-comments/commit/750a3865c403f4b9262ff450b6305f81547b1718))
* create base plugin ([57841b1](https://github.com/focusreactive/payload-plugin-comments/commit/57841b154958387e4836d6aeb33751046717af92))
* create CollectionLabels type ([ef0cd79](https://github.com/focusreactive/payload-plugin-comments/commit/ef0cd7925aaba41c90e9a1e500a7a23a6b53ce53))
* create CommentEditor component ([04d9a7a](https://github.com/focusreactive/payload-plugin-comments/commit/04d9a7a3c0c7a257e9cedd35e910e0aa725e8d59))
* create extractPayload utility ([e5fb348](https://github.com/focusreactive/payload-plugin-comments/commit/e5fb348525f6c2a2171cb9af1d2dd5b1f10f816d))
* forward locale in getDocumentTitles ([a07d48c](https://github.com/focusreactive/payload-plugin-comments/commit/a07d48cbcf8da18a0e962dddb83c106f9741ae2d))
* forward locale through syncAllCommentsData ([f26e23e](https://github.com/focusreactive/payload-plugin-comments/commit/f26e23e0ec14a559c51a11d08b4ae056b30918c4))
* load collection labels ([b7d5ec7](https://github.com/focusreactive/payload-plugin-comments/commit/b7d5ec73e548f5e9aa9eb712a03f7bdb3dfe233f))
* pass currentLocale when re-syncing in CommentsProvider ([e41b5b7](https://github.com/focusreactive/payload-plugin-comments/commit/e41b5b73681d5e8d5c1916e5948f0835023dff38))
* provide payload as a prop to all services ([ce05a34](https://github.com/focusreactive/payload-plugin-comments/commit/ce05a342d1ee1990b45cd40ec38c64acd85918c0))
* provide translations for UI, merge translations ([8e312a8](https://github.com/focusreactive/payload-plugin-comments/commit/8e312a87e2f680fdf49c0cb02192f54c9e7237ff))
* remove passing just slug to CollectionEntry ([1271fab](https://github.com/focusreactive/payload-plugin-comments/commit/1271fab3841de97fac3be05c76e87c1d215235ad))
* resolve collection label in collapsible group ([81ce334](https://github.com/focusreactive/payload-plugin-comments/commit/81ce334337c45f5a07b4b07f6199274107fd3591))
* set payload config in GlobalCommentsLoader ([f01aca3](https://github.com/focusreactive/payload-plugin-comments/commit/f01aca3a19f6eadf7a61f1cdd9324027593fa428))
* set payload config to globalThis ([ab9343f](https://github.com/focusreactive/payload-plugin-comments/commit/ab9343f1ba1df3352fb0ed19b5a82df82814d038))
* split utils by domain folders ([30de5af](https://github.com/focusreactive/payload-plugin-comments/commit/30de5af5e687132863c1f77e40b3ca3e41ed14fa))
* store Payload config ([35ea924](https://github.com/focusreactive/payload-plugin-comments/commit/35ea924f8998a9852ab47c8c5ca5c2bfd246d9b0))
* use payload native drawer ([8996ba2](https://github.com/focusreactive/payload-plugin-comments/commit/8996ba2ac4285dde27b37456940c5d06484216a2))
* write js doc comments for plugin config types ([9a86d6a](https://github.com/focusreactive/payload-plugin-comments/commit/9a86d6a708c1ad6308e8a7aed456a045552af5d9))
