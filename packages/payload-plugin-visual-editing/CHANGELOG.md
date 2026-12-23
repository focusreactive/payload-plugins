## @focus-reactive/payload-plugin-visual-editing [3.1.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.1.2...@focus-reactive/payload-plugin-visual-editing@3.1.3) (2026-12-23)


### Bug Fixes

* **visual-editing:** row operations follow-ups from the demo QA ([#320](https://github.com/focusreactive/payload-plugins/issues/320)) ([045acc9](https://github.com/focusreactive/payload-plugins/commit/045acc92de74c4dca9d968610c196a1054cc3f6a))

## @focus-reactive/payload-plugin-visual-editing [3.1.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.1.1...@focus-reactive/payload-plugin-visual-editing@3.1.2) (2026-12-18)

## @focus-reactive/payload-plugin-visual-editing [3.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.1.0...@focus-reactive/payload-plugin-visual-editing@3.1.1) (2026-12-17)


### Bug Fixes

* **visual-editing:** renew the preview grant on an edit, not on a timer ([#400](https://github.com/focusreactive/payload-plugins/issues/400)) ([147e659](https://github.com/focusreactive/payload-plugins/commit/147e659bc0c6408cf4a849285b67bc792b9ff5a8)), closes [#399](https://github.com/focusreactive/payload-plugins/issues/399)

# @focus-reactive/payload-plugin-visual-editing [3.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.7...@focus-reactive/payload-plugin-visual-editing@3.1.0) (2026-12-16)


### Features

* **cms:** tidy the Ideal CMS admin, search and content refresh ([#408](https://github.com/focusreactive/payload-plugins/issues/408)) ([0a7a679](https://github.com/focusreactive/payload-plugins/commit/0a7a679891ae6dbc32e00ff5f7c2e534592bd68d))

## @focus-reactive/payload-plugin-visual-editing [3.0.7](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.6...@focus-reactive/payload-plugin-visual-editing@3.0.7) (2026-12-16)


### Bug Fixes

* **visual-editing:** stop timers and pending work once an overlay is disposed ([#402](https://github.com/focusreactive/payload-plugins/issues/402)) ([138d053](https://github.com/focusreactive/payload-plugins/commit/138d0539c770a7dd33650f5e92912d17f09a1a00))

## @focus-reactive/payload-plugin-visual-editing [3.0.6](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.5...@focus-reactive/payload-plugin-visual-editing@3.0.6) (2026-12-15)


### Bug Fixes

* **visual-editing:** keep a prepared row state apart per document ([#398](https://github.com/focusreactive/payload-plugins/issues/398)) ([e9f34f9](https://github.com/focusreactive/payload-plugins/commit/e9f34f9d448d997ca0552ebc5d4945069817d20f))

## @focus-reactive/payload-plugin-visual-editing [3.0.5](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.4...@focus-reactive/payload-plugin-visual-editing@3.0.5) (2026-12-14)


### Bug Fixes

* **visual-editing, audit-log:** a restore token works once, and audit events survive unusual requests ([#390](https://github.com/focusreactive/payload-plugins/issues/390)) ([05319cf](https://github.com/focusreactive/payload-plugins/commit/05319cfe9293ec33c0ef708d1c7847088a163e91))

## @focus-reactive/payload-plugin-visual-editing [3.0.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.3...@focus-reactive/payload-plugin-visual-editing@3.0.4) (2026-12-14)

## @focus-reactive/payload-plugin-visual-editing [3.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.2...@focus-reactive/payload-plugin-visual-editing@3.0.3) (2026-12-13)

## @focus-reactive/payload-plugin-visual-editing [3.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.1...@focus-reactive/payload-plugin-visual-editing@3.0.2) (2026-12-11)


### Bug Fixes

* **visual-editing:** answer a page that states a locale when the admin has none ([#384](https://github.com/focusreactive/payload-plugins/issues/384)) ([c5e6688](https://github.com/focusreactive/payload-plugins/commit/c5e6688d40cb75f48ffffa9e50364f927af80011))

## @focus-reactive/payload-plugin-visual-editing [3.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@3.0.0...@focus-reactive/payload-plugin-visual-editing@3.0.1) (2026-12-10)


### Bug Fixes

* **visual-editing:** show the stored-row error message in a production build ([#367](https://github.com/focusreactive/payload-plugins/issues/367)) ([efb23d5](https://github.com/focusreactive/payload-plugins/commit/efb23d5324d329fa7653a91ff70a3c72f69e0229)), closes [#361](https://github.com/focusreactive/payload-plugins/issues/361)

# @focus-reactive/payload-plugin-visual-editing [3.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.2.0...@focus-reactive/payload-plugin-visual-editing@3.0.0) (2026-12-09)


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

# @focus-reactive/payload-plugin-visual-editing [2.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.1.0...@focus-reactive/payload-plugin-visual-editing@2.2.0) (2026-12-08)


### Features

* **guard,workflows,audit-log:** stricter defaults, input limits and repo security checks ([#317](https://github.com/focusreactive/payload-plugins/issues/317)) ([121406d](https://github.com/focusreactive/payload-plugins/commit/121406dd255528ca03ca4fdebfa6062c1bf4e662))


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.2.0

# @focus-reactive/payload-plugin-visual-editing [2.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.0.4...@focus-reactive/payload-plugin-visual-editing@2.1.0) (2026-12-08)


### Features

* **visual-editing:** move, add, duplicate, delete and hide blocks right on the page ([#273](https://github.com/focusreactive/payload-plugins/issues/273)) ([0b9af3d](https://github.com/focusreactive/payload-plugins/commit/0b9af3db1fbb32af2fe1aaf849cf5d2d9ed0987a))

## @focus-reactive/payload-plugin-visual-editing [2.0.4](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.0.3...@focus-reactive/payload-plugin-visual-editing@2.0.4) (2026-12-07)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.2

## @focus-reactive/payload-plugin-visual-editing [2.0.3](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.0.2...@focus-reactive/payload-plugin-visual-editing@2.0.3) (2026-12-07)


### Bug Fixes

* **visual-editing:** ignore a locale on projects without localization ([#311](https://github.com/focusreactive/payload-plugins/issues/311)) ([138dd15](https://github.com/focusreactive/payload-plugins/commit/138dd15055e9b989ceb30e218f9d12a05b2c6b66))

## @focus-reactive/payload-plugin-visual-editing [2.0.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.0.1...@focus-reactive/payload-plugin-visual-editing@2.0.2) (2026-12-04)


### Bug Fixes

* **visual-editing:** frame the focused field after a long scroll and follow drawers of the open document ([#297](https://github.com/focusreactive/payload-plugins/issues/297)) ([0546530](https://github.com/focusreactive/payload-plugins/commit/054653048788ef4694468974099e5023d9ddea5d))

## @focus-reactive/payload-plugin-visual-editing [2.0.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@2.0.0...@focus-reactive/payload-plugin-visual-editing@2.0.1) (2026-12-04)


### Dependencies

* **@focus-reactive/payload-plugin-guard:** upgraded to 0.1.1

# @focus-reactive/payload-plugin-visual-editing [2.0.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.9.0...@focus-reactive/payload-plugin-visual-editing@2.0.0) (2026-12-04)


### Bug Fixes

* check access in every plugin through one shared guard ([#295](https://github.com/focusreactive/payload-plugins/issues/295)) ([87c1a07](https://github.com/focusreactive/payload-plugins/commit/87c1a076019266027f3ccb1d49bede24a6c7b55d))


### BREAKING CHANGES

* every plugin requires an access policy built with @focus-reactive/payload-plugin-guard and Payload 3.90 or newer. The upgrade guide in each package README lists the changes.

# @focus-reactive/payload-plugin-visual-editing [1.9.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.8.0...@focus-reactive/payload-plugin-visual-editing@1.9.0) (2026-12-04)


### Bug Fixes

* **visual-editing:** a click anywhere in the frame of a text a link holds edits it, the page keeps only icons and nested controls ([f1b9831](https://github.com/focusreactive/payload-plugins/commit/f1b983102e5c8a6076747567f70b41bb1dc4ee60))
* **visual-editing:** a click beside a line of text puts the caret at the nearest end ([7e83f2d](https://github.com/focusreactive/payload-plugins/commit/7e83f2dafa3952c3e40de52c1c57bd9fb6376a73))
* **visual-editing:** a field of a row the form holds no entry of resolves to its own block, and never to the row of another ([04cff57](https://github.com/focusreactive/payload-plugins/commit/04cff578936050632308a9d9de8e68aa2a637192))
* **visual-editing:** a gesture that starts in a text being edited stays out of the page's drag and slider handlers ([6bd83c0](https://github.com/focusreactive/payload-plugins/commit/6bd83c0e067411081b504a65daaf7abc9e8bc6c7))
* **visual-editing:** ask the admin of a pop-up for its forms again until it answers ([d32e4b4](https://github.com/focusreactive/payload-plugins/commit/d32e4b46a8f640043a83c17d27de15698dd74977))
* **visual-editing:** cancel the pending frame when a new focus arrives or the page tears down ([d4b56b2](https://github.com/focusreactive/payload-plugins/commit/d4b56b215b4ae06ccd945d2ab79d944f13f0ef36))
* **visual-editing:** do not tell the page a draft was saved when the plugin reverts the form to its baseline ([d90a0f3](https://github.com/focusreactive/payload-plugins/commit/d90a0f329bc29f664272fdb4a56f997d67b35439))
* **visual-editing:** edit the text of a control whose layer covers its row, judged by the pointer's place ([8f2787f](https://github.com/focusreactive/payload-plugins/commit/8f2787f3ae6296dfbbbd9d93d3baf786e65d5570))
* **visual-editing:** hide the frames of fields a pinned layer such as a full-screen menu paints over ([79875b0](https://github.com/focusreactive/payload-plugins/commit/79875b037489374d806443be110c5667a2d9c4c0))
* **visual-editing:** keep the read-only twin of an edited rich text over the page element until the page renders the edited value, also when the edit goes to the admin form, so the field never shows the old content ([62e063c](https://github.com/focusreactive/payload-plugins/commit/62e063c7f8cd8588c871a7f6adc2fd7053d990e8))
* **visual-editing:** keep the toolbar focus on an enabled control when the link button is disabled ([742e126](https://github.com/focusreactive/payload-plugins/commit/742e126de6293208801e335fb0fd1c7574264acd))
* **visual-editing:** keep trying to focus a field until it holds the focus once its row is shown ([3c21f9b](https://github.com/focusreactive/payload-plugins/commit/3c21f9bd4348b90015e13c2583c6bbce05a6a16a))
* **visual-editing:** let covers through on pointerdown so the first touch tap lands on the text ([591b176](https://github.com/focusreactive/payload-plugins/commit/591b17638245191f01d05bac8371dddf74f411d9))
* **visual-editing:** let mailto, tel and download links through and check the preview url ([ababa7a](https://github.com/focusreactive/payload-plugins/commit/ababa7a432bceb84c0e60fc28347e2358772ed1a))
* **visual-editing:** let the pointer through a control's stretched layer and keep a caret visible while its text is edited ([44f76c0](https://github.com/focusreactive/payload-plugins/commit/44f76c03c9c5d1530b837a822072ad32c87f486d))
* **visual-editing:** links do not navigate in the Live Preview with the mode off ([1feb6b4](https://github.com/focusreactive/payload-plugins/commit/1feb6b4f50d18925a7193525fec301e2e5ba65b1))
* **visual-editing:** one rich-text-value request per field, kept for a minute, so the editor opens at once after a hover ([48c6635](https://github.com/focusreactive/payload-plugins/commit/48c6635dc97c2da3a0d781c64ecd674e1fd101e9))
* **visual-editing:** open another document's tab from the page inside the click, never from the admin ([9229ca3](https://github.com/focusreactive/payload-plugins/commit/9229ca3cba653cfe20d3abe05ff3533d50c193ed))
* **visual-editing:** open the admin tab for a field with noopener ([fec3f43](https://github.com/focusreactive/payload-plugins/commit/fec3f435acb37ea8f338f1e0cdf43cb9c5d4fe67))
* **visual-editing:** put the caret through a layer the page stretched over the edited text, and let the pointer through it while editing ([e8206e7](https://github.com/focusreactive/payload-plugins/commit/e8206e71eecfdf3b3b5f587533389b64fb7f5593))
* **visual-editing:** remove only its own opening loader on stop ([2075179](https://github.com/focusreactive/payload-plugins/commit/20751796f485d0cd95985943b855d13280c9e60e))
* **visual-editing:** scope the cached editor formats to the signed-in user and prune expired ones ([a118f3c](https://github.com/focusreactive/payload-plugins/commit/a118f3cacf5a956b76b3f82fbeb1bb8087861f46))
* **visual-editing:** start the Live Preview window the admin opened in Always, as its storage is not the one of the iframe ([815204e](https://github.com/focusreactive/payload-plugins/commit/815204e8e48f0b95df78160e775113ace5f28851))
* **visual-editing:** sync form focus only from the main document and skip repeat clicks ([24dc08f](https://github.com/focusreactive/payload-plugins/commit/24dc08fd6ba1f16409fba05f1c7deec7ad010d99))
* **visual-editing:** tell the page an autosaved draft was saved once the form is no longer modified ([c25350e](https://github.com/focusreactive/payload-plugins/commit/c25350e3ebe7a08de642e0a2d01b52657ce98ec4))
* **visual-editing:** the block type menu opens on the side where it fits, and scrolls where neither side holds it ([3a93c2c](https://github.com/focusreactive/payload-plugins/commit/3a93c2c81c7951cfda90c8a66187d1fbe598a065))
* **visual-editing:** the nearest-rect probe stays inside the rect, so a click right of a line puts the caret at its end ([c6ee6d1](https://github.com/focusreactive/payload-plugins/commit/c6ee6d1ac493205d347e6acfc5a3c63886f052d4))
* **visual-editing:** the scroll to a focused field clears the site's pinned bars, and only a field a visitor sees gets a frame ([c7cc17c](https://github.com/focusreactive/payload-plugins/commit/c7cc17c0c216e21a8694c3019fad2f52cf5dcd3d))
* **visual-editing:** the toolbar is not a cover of the edited text, and sits off the field's text ([686d919](https://github.com/focusreactive/payload-plugins/commit/686d9198eeaa9cd33a48ef1c750f37bca97e4c91))
* **visual-editing:** type the code format of the backtick shortcut ([bd1f865](https://github.com/focusreactive/payload-plugins/commit/bd1f865b4601295bba65b326ad8382059e7762e1))


### Features

* **visual-editing:** colour targets that open in the admin and targets of a global ([04ee8b8](https://github.com/focusreactive/payload-plugins/commit/04ee8b816c170c05bdfa03ecbca56d28210c669a))
* **visual-editing:** force a normal cursor on targets and expose the mode on the page root ([2a89e73](https://github.com/focusreactive/payload-plugins/commit/2a89e73ab99460894dfdd701761c671c9eb4333e))
* **visual-editing:** in the Live Preview with the mode off an internal link goes to the preview the site names for it ([bbdfeed](https://github.com/focusreactive/payload-plugins/commit/bbdfeedcabac20ecbf38e648803c572e3ba868a0))
* **visual-editing:** links do not navigate while visual editing is on ([fbab949](https://github.com/focusreactive/payload-plugins/commit/fbab9492e60e97e9015867c43d4aeee426360ad5))
* **visual-editing:** open fields of a global in the admin, globals option restores inline ([6961bbc](https://github.com/focusreactive/payload-plugins/commit/6961bbccebeed11df32e70261518c31839ae89e5))
* **visual-editing:** open fields of other documents in the admin, in a new tab, drawn teal ([bac5142](https://github.com/focusreactive/payload-plugins/commit/bac51421f165f355ce58b7bffe60facf7a7d0b77))
* **visual-editing:** Server-Timing on the draft-field endpoints and a delayed Opening loader while a rich text open waits, with a 10 s limit ([a1bb7cb](https://github.com/focusreactive/payload-plugins/commit/a1bb7cbf959bdadc43738193745c0865ec807b8a))
* **visual-editing:** show the rich text toolbar with the caret alone and turn typed backticks into inline code ([4078256](https://github.com/focusreactive/payload-plugins/commit/4078256b511f9a81a87a9f91950a7f94be8e9f4a))
* **visual-editing:** the Live Preview frames the field the editor focuses in the form, and every genuine focus counts ([6582f23](https://github.com/focusreactive/payload-plugins/commit/6582f23e710885b2b1308e0ed2a3542b1d00fdeb))
* **visual-editing:** the Live Preview scrolls to the block the editor works on in the admin form ([0e887ab](https://github.com/focusreactive/payload-plugins/commit/0e887ab98b90e9e4460dfa3a1a127d376584e7fd))

# @focus-reactive/payload-plugin-visual-editing [1.8.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.7.2...@focus-reactive/payload-plugin-visual-editing@1.8.0) (2026-11-30)


### Bug Fixes

* **visual-editing:** allow the formats of the stored value on top of the editor and the state the editor was shown only in the form again, as before the field write module, so the endpoint takes no format the editor was not shown ([7f856a5](https://github.com/focusreactive/payload-plugins/commit/7f856a5bc3fe30da13ef714d4fa3a84d2d2506b1))
* **visual-editing:** answer media options as not editable when the update access of the document cannot be checked, as the documents endpoint answers read-only, instead of failing the request ([683e1cd](https://github.com/focusreactive/payload-plugins/commit/683e1cd87ea70283f9ed2c77b7d1fc965d73b3f4))
* **visual-editing:** answer the CORS preflight of the unsaved rich text endpoint for a page on any origin, so the browser lets the page post to it when it sends a header that needs one ([d251c38](https://github.com/focusreactive/payload-plugins/commit/d251c386cf9b04904a3c4751bd3e3aa4cfe235ff))
* **visual-editing:** answer the value of rich text in a row the draft does not hold yet as nothing yet, not as a refusal ([cc971f6](https://github.com/focusreactive/payload-plugins/commit/cc971f6402bb667728a6c35b0b544b801267d6bc))
* **visual-editing:** ask the editor in the pop-up of Live Preview to pick the image in the admin window, and bring that window to the front ([d75f1aa](https://github.com/focusreactive/payload-plugins/commit/d75f1aaf6e0155728f15bfe31626174f3a7213f8))
* **visual-editing:** ask the frame only from a draft page of a real origin, apply the Live Preview rule only inside the admin, and stop instant preview once the frame turns it off ([84121ce](https://github.com/focusreactive/payload-plugins/commit/84121ce71b717523b529f8b02e494b7101ff389f))
* **visual-editing:** ask which documents the page shows as soon as editing on the page turns on, since a page often starts with it off until it knows its mode, so the badge names a header before the pointer reaches it ([c8aaf0c](https://github.com/focusreactive/payload-plugins/commit/c8aaf0c3d48f38e4c23b7ed86ee8b9078a06d873))
* **visual-editing:** change only the text beside other elements when the editor types over a wider selection or deletes a word or a line ([c956e5d](https://github.com/focusreactive/payload-plugins/commit/c956e5daebf84d1ca496f1fc23b9d6a5087f0a82))
* **visual-editing:** clip each text drawn past the box of a target by the box nearest that text, as the hit area does, so the frame of a link whose label rolls out of an overflow-hidden box inside it on hover keeps to the link instead of stretching below it ([c8aa21d](https://github.com/focusreactive/payload-plugins/commit/c8aa21d3e43f500e22793090cbff78f1cac47aa3))
* **visual-editing:** clip the text of a target by the box nearest the text, not the target, so a label that rolls out of an overflow-hidden box inside a link on hover, with a copy shown in its place, keeps the click and the frame on the link instead of handing them to an image beneath it ([a06ed68](https://github.com/focusreactive/payload-plugins/commit/a06ed68aa035a9a418b47410038835458c7fc033))
* **visual-editing:** close the link field of the rich text toolbar when the text is pressed again, so its Save cannot link the range selected afterwards with the address typed for the one before ([df6b14a](https://github.com/focusreactive/payload-plugins/commit/df6b14aadb3b87c6d7f358442b90731a0e1537c3))
* **visual-editing:** compare the rendered blocks of rich text with the stored ones also when the site keeps the markers of its text, as a site that renders Markdown typed into the field keeps them on its prose, and open the field in the admin when the page has not rendered the state the edit would begin from ([5d27f91](https://github.com/focusreactive/payload-plugins/commit/5d27f9101cd3d7065667753286c6c356250ee4b0))
* **visual-editing:** count a control that paints a background colour, a border or a shadow, itself or in a pseudo-element, as drawn, so a click on it goes to the page ([839a764](https://github.com/focusreactive/payload-plugins/commit/839a7643ecc4abd9de93a411e5652c261bc9ca91))
* **visual-editing:** count a line of text as shown only while at least a quarter of its height stays inside the box that clips it, so the strip of the line box a rolled-out label leaves behind no longer hands the frame and the click of its link to an image beneath ([40468f0](https://github.com/focusreactive/payload-plugins/commit/40468f096f1a5cceb8b60c4f102df640ce21e5c5))
* **visual-editing:** count an edit undone with Escape as no longer in the form when it gives the form back the value the field had before it, so the status no longer says in the form for good after the form went back to its saved value and posted no save ([e69f6ff](https://github.com/focusreactive/payload-plugins/commit/e69f6ff06d7603d78be425748240d99df6e7b8cd))
* **visual-editing:** count any edit that gives the form back the value it began with as no longer in the form, also when a click elsewhere, a blur or Enter ends it after the editor took the change back, so the status no longer says in the form for good next to a clean form ([9347811](https://github.com/focusreactive/payload-plugins/commit/934781149ab406a8b562606035d91d4b552a2446))
* **visual-editing:** count no space the site renders before a text hidden from readers at the end of a block, such as the permalink of a heading, when the first click on rich text is turned into a caret, as the stored heading holds no such space ([fd92f8d](https://github.com/focusreactive/payload-plugins/commit/fd92f8d3f301bcff7d9e0a2d67b89fd36f1b4998))
* **visual-editing:** count no white space between blocks and no text hidden from readers, such as the permalink of a heading, when a click on rich text without markers of its leaves is turned into a caret, so the caret lands where the editor clicked ([3f494f3](https://github.com/focusreactive/payload-plugins/commit/3f494f36d2ec25ccd925bbb2b19b1fdb6c3f1af6))
* **visual-editing:** decide while the pointer is over it whether text is shown, so text the page reveals later can be edited ([c220b39](https://github.com/focusreactive/payload-plugins/commit/c220b395a3ed6072c850fced9f75253513f77c38))
* **visual-editing:** describe a picked image from a text or textarea field of its media, in the list of the page and in the drawer of the admin alike ([8d21700](https://github.com/focusreactive/payload-plugins/commit/8d21700730f07a6952ea84337c2986cdf07f8fd5))
* **visual-editing:** draw no resting frame around a target with no area left once the elements that clip their content cut it, such as the answer of a closed question, and draw it again once the page opens it ([ed8404e](https://github.com/focusreactive/payload-plugins/commit/ed8404ee6b93f5da20719031d219818e2d86840d))
* **visual-editing:** draw the frame around the letters of text taller than its line height ([fbba511](https://github.com/focusreactive/payload-plugins/commit/fbba51170316315ae6f1417000c350dcafd7c00b))
* **visual-editing:** edit a heading a script split into an element per letter, word or line as one text, with the caret at the letter clicked, and keep the text and the caret when the script splits it again during the edit ([80da53f](https://github.com/focusreactive/payload-plugins/commit/80da53f504c4b3f29edce62c71028ffd10bb2fb8))
* **visual-editing:** edit a split heading in a text that holds only its value, without the indentation of the template around it ([64a5d13](https://github.com/focusreactive/payload-plugins/commit/64a5d133b26d42546db5621e500179588d089f5c))
* **visual-editing:** edit a text in a link or button that shows other text too in its own element, such as the name and the role on an author card, instead of opening the admin, and keep the link from navigating on a click on the text ([e8fd896](https://github.com/focusreactive/payload-plugins/commit/e8fd896ef2360e40131778e309d8cf72b66c6779))
* **visual-editing:** edit a text on the page only when the text it was rendered with is as long as the value its marker names, and open the field in the admin otherwise, so a piece of a value the template split, such as a full stop after an accented word, is never saved as the whole field ([4255325](https://github.com/focusreactive/payload-plugins/commit/4255325e23e902cd7b0d649c57b53ce9a935b5a8))
* **visual-editing:** edit text beside other elements in the node the page rendered, without a wrapper ([47f5e1c](https://github.com/focusreactive/payload-plugins/commit/47f5e1ca68d684064a4c2b9123aae468db76e740))
* **visual-editing:** edit text on the page next to other elements of the same line ([e71f570](https://github.com/focusreactive/payload-plugins/commit/e71f57034cd08c3708e1bf2896ec98db2675b683))
* **visual-editing:** end the time a window the admin opened waits for its forms by the timer itself, not by the clock, so a timer that fires a moment early still asks about the documents of the page ([5b3ea04](https://github.com/focusreactive/payload-plugins/commit/5b3ea046a62c8f454218eb0429ffb0c2c5cc69e6))
* **visual-editing:** find a target beneath a layer of the page that takes the pointer ([8ee383b](https://github.com/focusreactive/payload-plugins/commit/8ee383b305f9d508c72ed90a4c860d4ecc04c869))
* **visual-editing:** find a target beneath a layer that draws no text, media or image of its own where the pointer is, such as the content of a hero laid over its image or a gradient that darkens it, while text and an image a layer paints there still win ([88af923](https://github.com/focusreactive/payload-plugins/commit/88af9233c19e092bed74e720cb3d8f45163abf2e))
* **visual-editing:** find a target only in the part of it left once the elements that clip their content cut it, and begin no edit on a target they clip away entirely, so an item of a closed menu is neither framed nor edited where nothing of it is shown ([83105b7](https://github.com/focusreactive/payload-plugins/commit/83105b73941cd351e6fd4fc7f9d7264a89136446))
* **visual-editing:** find a target, and judge the way to its badge, by the box its frame takes, so a fill image beneath a stretched link is offered too, now that the Edit label is placed apart from the frame ([6ea9a4d](https://github.com/focusreactive/payload-plugins/commit/6ea9a4d8d93877f505cfd0627cf7a1bd3997b782))
* **visual-editing:** find the covers in the page that holds the target, not in the page the overlay script was loaded in, so a target in a frame is framed and badged around the covers of its own page ([9c74356](https://github.com/focusreactive/payload-plugins/commit/9c74356e8726664965c6974e71e07800aa718bcd))
* **visual-editing:** focus a control of the value of a field that holds no input, such as the file card or the choose and create buttons of an upload, before one in its label, description or what another plugin renders beside them, such as the Add comment button of the comments plugin ([48dd7fc](https://github.com/focusreactive/payload-plugins/commit/48dd7fc5cd10146a472bacf948b9883907038b39))
* **visual-editing:** focus the first button, link or other control the editor can reach in a field that holds no input, such as the file card or the choose and create buttons of an upload, when the admin opens it from the page, so the focus no longer stays on the body ([5065bf7](https://github.com/focusreactive/payload-plugins/commit/5065bf7ecdfc712f2bde93b78c98e177a19d757a))
* **visual-editing:** frame and hit only the text that its box does not cut off ([d4848f6](https://github.com/focusreactive/payload-plugins/commit/d4848f6d715781e3a96abef61b5958ad1af06417))
* **visual-editing:** frame the letters of text that an element inside the target holds ([32e432b](https://github.com/focusreactive/payload-plugins/commit/32e432bc1ff8856c5c3cb8572c3063b2130da6a9))
* **visual-editing:** give a split heading back as it was when its edit cannot begin after its split was hidden ([d20503f](https://github.com/focusreactive/payload-plugins/commit/d20503f0c94038d1aced00e960f5b225049c2b27))
* **visual-editing:** give each media request of the pop-up an id that never repeats, fail it at once when the window of the admin is closed, and stop waiting for it once the channel is disposed ([eecf4f3](https://github.com/focusreactive/payload-plugins/commit/eecf4f330075b9ed0fb7934c6b1c7f5497e706bc))
* **visual-editing:** give each media request of the pop-up an id that works where the page has no crypto.randomUUID, and answer no answer to every request still waiting when the channel is disposed ([4296063](https://github.com/focusreactive/payload-plugins/commit/42960632ac0b9e2445234b979c7a76761b98c1b6))
* **visual-editing:** hide the elements of a split heading while it is edited instead of removing them, and give them back as they were when the edit ends, so React or the script that made them can still change them ([908aa2b](https://github.com/focusreactive/payload-plugins/commit/908aa2bc83191595e32c65fd63d03c32fc5798db))
* **visual-editing:** hide the toolbar of rich text while the edited text is out of the window ([4019b9a](https://github.com/focusreactive/payload-plugins/commit/4019b9abb401c7b7b694fb178f223954bf882884))
* **visual-editing:** judge the way to the badge by where the pointer enters or leaves a target, since the browser fires those events before the move ([6249f96](https://github.com/focusreactive/payload-plugins/commit/6249f96bf745be69fd837008d60db10494339fe8))
* **visual-editing:** judge the way to the badge only by its parts outside the target, so leaving a photo for its caption past its Replace image button moves the badge, and keep the margin of the way at most 48 pixels ([b33db3b](https://github.com/focusreactive/payload-plugins/commit/b33db3bbe2265dca91e23dd33c6ea20e6847862b))
* **visual-editing:** keep a control that holds its text only once white space is set aside as a holder it shares with its other elements, so a render of the text without its marker never removes an icon beside it ([52e84d0](https://github.com/focusreactive/payload-plugins/commit/52e84d0d09cbf516a145f0c5b5deeabe05c59dd6))
* **visual-editing:** keep a deletion at the edge of text beside other elements from reaching them when the browser gives no target range ([6921679](https://github.com/focusreactive/payload-plugins/commit/69216791e14f3c1541d6b910e501eaf961017762))
* **visual-editing:** keep a selection and what is typed over it inside the value of a text alone in its element, as for a text beside other elements, so the whitespace of the template stays and the spaces the editor typed at the edges of the value are saved ([ab5263f](https://github.com/focusreactive/payload-plugins/commit/ab5263fd13a252b607b51072fe8cfa39e227c3ab))
* **visual-editing:** keep a space the editor put at the start of a text beside an icon when the text is edited again before the page renders the saved value ([1f1646f](https://github.com/focusreactive/payload-plugins/commit/1f1646f80f3102cd0355ee9d21c0854256ab3502))
* **visual-editing:** keep an empty heading or paragraph the site renders with nothing inside at no height in the rich text editor of the page, until the caret is put in it ([b053f33](https://github.com/focusreactive/payload-plugins/commit/b053f331e95c3af70d196cb658a5b1fb9a172708))
* **visual-editing:** keep an image or block of rich text shown as a copy of the site within the width of the edited text, so a wide image does not run out of its frame ([87d72df](https://github.com/focusreactive/payload-plugins/commit/87d72df8438866847a0ca414cb0bf219c3e6a154))
* **visual-editing:** keep Backspace at the start and Delete at the end of a value its template indents from the whitespace of the template, and save no whitespace of the template once a deletion took part of it, for a text alone in its element and beside other elements ([233dc65](https://github.com/focusreactive/payload-plugins/commit/233dc65af56af9a23f24effe2df4aee5f9e88fcb))
* **visual-editing:** keep hearing the admin until the saves a disposed overlay flushed are answered, within a time limit, and ask the admin nothing once the channel is disposed ([138fe5c](https://github.com/focusreactive/payload-plugins/commit/138fe5c7226f4f3d7b9339dc339119149214892b))
* **visual-editing:** keep the admin form changed when an edit from the page is taken back after an autosave may have stored it, so the autosave stores the value brought back too ([1c02394](https://github.com/focusreactive/payload-plugins/commit/1c02394ad68da4194b541083325caf79472cb500))
* **visual-editing:** keep the badge of an image while the pointer crosses a text drawn over the image on its way to the Replace image button inside the image ([3cf2dbe](https://github.com/focusreactive/payload-plugins/commit/3cf2dbec6f00e99a97486094287e792596cee93f))
* **visual-editing:** keep the badge while the pointer bows a little off the straight way to it, and let another target on the way take it only once the pointer rests there ([0494961](https://github.com/focusreactive/payload-plugins/commit/04949614b49bab6493295a00ec785c000ff98d53))
* **visual-editing:** keep the badge while the pointer is on it or on its way there from the frame, and leave the layers of the overlay out of the hover and the click ([fddf96f](https://github.com/focusreactive/payload-plugins/commit/fddf96f6b8009cc3dac02bbbc0d579ecc03a47d2))
* **visual-editing:** keep the badge while the pointer rests between its target and the badge, such as above the question of an accordion inside its button, so the badge is still there to take the click instead of the control beneath it ([780a5ac](https://github.com/focusreactive/payload-plugins/commit/780a5acf81d12881db0806be5b8a4dc157951eae))
* **visual-editing:** keep the editing keys of a text edited on the page from the key handlers of the site around it, such as a menu that moves the focus on End, and leave shortcuts with Cmd or Ctrl to the page ([192f320](https://github.com/focusreactive/payload-plugins/commit/192f320552ad08e753e61e3e25bca4119d1b7a6b))
* **visual-editing:** keep the elements of a split heading hidden while a script rewrites their style during the edit, and give back only their display afterwards when the script changed their style ([9374c4a](https://github.com/focusreactive/payload-plugins/commit/9374c4a55be1e2e6b196c0cea45eb58ec5e5dc5b))
* **visual-editing:** keep the form of an upload collection marked as changed after the edits from the page, since a file picked in it is not one of the fields compared ([53de784](https://github.com/focusreactive/payload-plugins/commit/53de784306db53220c98a69a0b369ca9efb4bbf9))
* **visual-editing:** keep the icon of each place of a list whose items the site draws with icons that take turns while its rich text is edited, instead of the icon of the first item on every item ([e790c4a](https://github.com/focusreactive/payload-plugins/commit/e790c4acfa63e3b8d471f26cd374951d5c936d79))
* **visual-editing:** keep the leading white space of the value alone after an edit of a text its template indents, so the next edit before the page renders again saves no indentation into the field ([fbac4bb](https://github.com/focusreactive/payload-plugins/commit/fbac4bb481c3e9f4c4ed29fdc9273ee5ca269e4b))
* **visual-editing:** keep the Off, Hover and Always toggle inside a very narrow preview, wrapping its modes onto more lines instead of cutting them off on the left ([2ee74f4](https://github.com/focusreactive/payload-plugins/commit/2ee74f4020db6641670cd04a8a32fcb1ae83d701))
* **visual-editing:** keep the save status by the text or image an edit began on, which the overlay hands it, instead of the element that holds the focus or the caret when the status changes, as an edit ended by a click elsewhere moved it to the clicked element ([6f6cd46](https://github.com/focusreactive/payload-plugins/commit/6f6cd46310d648d0bbbfee3fe6a35bdd2d368355))
* **visual-editing:** keep the spaces a text starts and ends with when it is edited beside an icon or another element, and keep the whitespace of the page around it out of the saved value ([7dda419](https://github.com/focusreactive/payload-plugins/commit/7dda419fc1bde42d350237f79934805851d66079))
* **visual-editing:** keep the spaces the editor types at the ends of text beside other elements ([99bd8ce](https://github.com/focusreactive/payload-plugins/commit/99bd8cee282624337d8fcda4ddb467696bb0dc98))
* **visual-editing:** keep the toolbar of rich text clear of the toggle and in sight while a link is typed ([31328a4](https://github.com/focusreactive/payload-plugins/commit/31328a459cdcc7c5fd16b9a4a8a06d0c5a012eea))
* **visual-editing:** keep the typed lines in the node of the edit and the caret at its offset in the text when the page renders a multi-line field again ([32c6b2b](https://github.com/focusreactive/payload-plugins/commit/32c6b2b48d0ef33c7056ffe53c23c03d1c498119))
* **visual-editing:** keep the typed text of a split heading and hide its split again when its owner renders the split again from the text it had before the edit ([158d1de](https://github.com/focusreactive/payload-plugins/commit/158d1ded55fd9461c791261ec529d73f6bded74e))
* **visual-editing:** leave a click on a control of the page to the page and show what lies beneath it on hover ([e312f90](https://github.com/focusreactive/payload-plugins/commit/e312f9069294f267cdd401ebed17b1e6400f1be2))
* **visual-editing:** leave a click the keyboard makes, such as Enter on a focused link, to the page instead of taking it for a click at a point ([edccbeb](https://github.com/focusreactive/payload-plugins/commit/edccbeb32b575fd67d52ee98928d15963f6979ca))
* **visual-editing:** leave a deletion inside the text beside an icon to the browser and delete up to the edge of the text without touching the icon ([f7dffa8](https://github.com/focusreactive/payload-plugins/commit/f7dffa84d3f4f47f3c8e7f666b54bf88e80d1f4a))
* **visual-editing:** leave an empty or excluded description of an image without the marker of its upload field ([4b585d5](https://github.com/focusreactive/payload-plugins/commit/4b585d5c2213725326d03be2d093bd2d2fdccf9a))
* **visual-editing:** leave an undo during the composition of an input method to the browser, and undo the composed text of a text beside an icon in one step ([0cd0fea](https://github.com/focusreactive/payload-plugins/commit/0cd0fea6f7c4a73b50b1ccaaae70fcc949951f53))
* **visual-editing:** leave the block a selection only touches at its edge, as after a triple click, out of the marked blocks and the type the dropdown shows, as Lexical leaves it out of the change ([15d96c9](https://github.com/focusreactive/payload-plugins/commit/15d96c98ae0c407e73abcb379bfaa3f7fe3120fb))
* **visual-editing:** leave the refresh after a save of another document in Live Preview to Payload, which the admin reports it to, and call onEdited only for a save of a page of its own, so the preview refreshes once ([d105a6e](https://github.com/focusreactive/payload-plugins/commit/d105a6e4103ecc13293235e309d531a7c965fada))
* **visual-editing:** let a layer of the page that paints an image, text or media where the pointer is keep only the targets it is stacked above, so a target the page stacks higher, such as a tag with a z-index over a section background that takes the pointer, is framed and edited again ([5f94ef6](https://github.com/focusreactive/payload-plugins/commit/5f94ef68fd10948909f2cafebd7aa0ca8d6d0b27))
* **visual-editing:** let go of the elements of a split heading that its owner replaced during the edit, and show them again as they were ([339ee3b](https://github.com/focusreactive/payload-plugins/commit/339ee3bbcbc28c475204c76b90cf8cdb57f02249))
* **visual-editing:** let go of the text a split heading was edited in as soon as the edit ends, so the heading can be clicked and edited again at once ([712d8e1](https://github.com/focusreactive/payload-plugins/commit/712d8e1094647a867d731ab3648a0158a2bdd4b9))
* **visual-editing:** let the empty part of a text drawn over an image leave the frame, the badge and a click to the image, so only the letters of the text take the pointer from what is beneath ([94c54e0](https://github.com/focusreactive/payload-plugins/commit/94c54e0682815debb823764fd5fe1ecabffdf669))
* **visual-editing:** let the pop-up window of Live Preview ask the admin which forms are open, as it says no hello as a frame does, and ask about the documents it shows only through the admin once told, so a pop-up on another site names the owner of a target, the document a save went into and is refreshed after it ([ac5aeb1](https://github.com/focusreactive/payload-plugins/commit/ac5aeb150dcf75910b6b565fe597340c40c60cad))
* **visual-editing:** let the update access of a global read the whole global when the documents endpoint asks whether the editor may update it, as Payload reads it, instead of the id the endpoint selected for the title ([df284ad](https://github.com/focusreactive/payload-plugins/commit/df284ada837e4dfbe0b82f24c3be72a1b9ecd856))
* **visual-editing:** link the Edit badge to the admin's origin, so a new tab opens the admin ([4d68fae](https://github.com/focusreactive/payload-plugins/commit/4d68fae49e102411d9e7e8489b3e735c179d80e4))
* **visual-editing:** list only the images of the collection in the media picker of Replace image, and leave out other files such as a PDF or a JSON file ([20b845f](https://github.com/focusreactive/payload-plugins/commit/20b845fa9a6ce1230d00829d0d0516b98f5e0d6f))
* **visual-editing:** load the thumbnails of the media picker from the address buildImageUrl gives for them, at the size of a thumbnail, so they show when the admin is behind a login ([b4135ae](https://github.com/focusreactive/payload-plugins/commit/b4135ae5183ec336b252713bde75f3697b4eed4f))
* **visual-editing:** make no target of text the page hides for screen readers only ([d73d911](https://github.com/focusreactive/payload-plugins/commit/d73d9110dce6b014cbe69b073f5ce99b5349d6d2))
* **visual-editing:** mark every block a block type change applies to while its menu is open or pointed at, so a heading chosen for a few words of a paragraph that wraps or breaks into lines does not surprise by changing the whole paragraph, as Payload does ([0d90d6e](https://github.com/focusreactive/payload-plugins/commit/0d90d6ef3f9463bb37f448135adb6c520fcd2561))
* **visual-editing:** mark the admin form unchanged again when an edit from the page brings it back to what it held before the edits, unless the form held other changes ([90bd919](https://github.com/focusreactive/payload-plugins/commit/90bd919e0e615b69c6a9a8b3c13b200bf5211b2c))
* **visual-editing:** measure the box of a framed target once per redraw and each element that clips it once per redraw, and take an element that contains its paint as clipping too ([dac74c6](https://github.com/focusreactive/payload-plugins/commit/dac74c6ce7203dba9899a472c9c7c63b706a1f31))
* **visual-editing:** measure the frame of the target under the pointer again when its size changes, such as when an edit of it ends ([8dc4874](https://github.com/focusreactive/payload-plugins/commit/8dc48749670fe7e2e3271a4b383df9f035494ac9))
* **visual-editing:** move a caret left in the whitespace the template puts around a value to the edge of the value before a deletion, so Delete before the value and Backspace after it delete its first and last character instead of a space of the template ([bbaf14f](https://github.com/focusreactive/payload-plugins/commit/bbaf14fa46e9e159383ab054167d785c3d4a96ec))
* **visual-editing:** move the caret and the typed text of a text beside an icon out of the whitespace the page puts around its value, so that whitespace never ends up in the value ([bd6a3ff](https://github.com/focusreactive/payload-plugins/commit/bd6a3ffc7a1cfc7eb12f769d88ad9fd98be91a7b))
* **visual-editing:** move the resting frames only for a restyle around a framed text, read visibility afresh when they move, and stack targets under blends, clips, masks and size containers ([69894ce](https://github.com/focusreactive/payload-plugins/commit/69894ce0805cfbe8e25c69bb02228ca0e1adad22))
* **visual-editing:** move the resting frames when the page shows or hides text with a class, a style, a transition or an animation ([0040aa8](https://github.com/focusreactive/payload-plugins/commit/0040aa85d56aa05b4d4c6c27b62f93099206df4f))
* **visual-editing:** open or edit the target framed under a link that draws nothing where it is clicked, such as a link stretched over a card, instead of following the link ([945d355](https://github.com/focusreactive/payload-plugins/commit/945d3555a59e0d0826dd66711303c9b335529132))
* **visual-editing:** open rich text in the admin when the site renders it without markers and its blocks or their text do not follow the stored blocks, such as a paragraph of Markdown rendered as a table, instead of editing a copy that does not match the page ([36f3724](https://github.com/focusreactive/payload-plugins/commit/36f37243542a146b32e10d2ee81a8aa25b935e28))
* **visual-editing:** pick a replaced image in the drawer of the admin that opened the pop-up of Live Preview, without asking its API across origins ([ed492a4](https://github.com/focusreactive/payload-plugins/commit/ed492a42388558b009457423e2f17f9bdb89b90f))
* **visual-editing:** pick a replaced image in the pop-up of Live Preview on the page, listing and uploading the media through the admin that opened it ([ee43298](https://github.com/focusreactive/payload-plugins/commit/ee43298b2e0720be29846c751e419fa23ca15f98))
* **visual-editing:** place the toolbar of rich text below the text when there is no room above it ([cd8a9ec](https://github.com/focusreactive/payload-plugins/commit/cd8a9eca00ef5b3eb1b1d28215b1256836bdc9d2))
* **visual-editing:** post no body over 4 MiB and upload no file over 50 MiB through the admin for the page, and say in the README that a script on the Live Preview origin acts with the session of the editor on these endpoints ([ded0ce4](https://github.com/focusreactive/payload-plugins/commit/ded0ce46818a05f559eb83dce9878abd0aa5ff09))
* **visual-editing:** put Replace image and the Edit badge below a fixed or sticky layer of the page that covers the top of the target, found where they would go, and keep the badge left of the scrollbar ([f2c4777](https://github.com/focusreactive/payload-plugins/commit/f2c47778eb43c8e17cb08ef6715bbf10a43095bf))
* **visual-editing:** put the caret in a split heading after the letter clicked also when an emoji or another letter of two code units comes before it ([27c976b](https://github.com/focusreactive/payload-plugins/commit/27c976b04a8032e1a84ed2bf26a05ff64b5e6c93))
* **visual-editing:** read a document the page says it wrote only when the admin has that collection or global and its id is no path segment of its own, so a slug such as .. never sends a request with the session elsewhere ([2e6c16f](https://github.com/focusreactive/payload-plugins/commit/2e6c16f2f62c68e9b20c2073383a492e8dc28725))
* **visual-editing:** read how far a word or line deletion without target ranges would reach, keep the elements beside the text, and leave uncancelable or composed deletions to the browser ([b1668d4](https://github.com/focusreactive/payload-plugins/commit/b1668d48ab3729baf00211bd3fedc3b1f33da14e))
* **visual-editing:** read the latest versions of a global whole when asking whether one held a row, since Payload ignores a select inside the version of a global, so a row a global held before is no longer taken for a new row with nothing to edit ([68b8008](https://github.com/focusreactive/payload-plugins/commit/68b8008d7acf375685d4ff597653836a0a0ab59f))
* **visual-editing:** read where a click on a split heading landed only once the page knows it edits that heading, before it joins the split text ([653ecc3](https://github.com/focusreactive/payload-plugins/commit/653ecc364abeb879a3ac38ad67c4c40766c7ab78))
* **visual-editing:** refuse an edit of another document in the form instead of dropping it, as an edit pinned to the form arrives there after the admin went to another document, so the page shows it was not saved ([ffe0e5f](https://github.com/focusreactive/payload-plugins/commit/ffe0e5f4031c2a5f867d2e02f515c0588937a318))
* **visual-editing:** refuse the value of rich text in a row another editor removed or in a group the user may not read ([225dcb7](https://github.com/focusreactive/payload-plugins/commit/225dcb74859613789cc1963b129fb172d3f126d9))
* **visual-editing:** remove only the text the editor typed apart when an edit ends, and leave a text a script of the page added beside it ([0f416a2](https://github.com/focusreactive/payload-plugins/commit/0f416a211cc6973608560d805623b1660ea77e4c))
* **visual-editing:** run visual editing only in the Live Preview frame of the admin, and keep the toggle in view ([a5311d5](https://github.com/focusreactive/payload-plugins/commit/a5311d5ee25ee80d1e2f6154f36bf8ec688a83dd))
* **visual-editing:** save a text alone in its element without the white space the template of the page puts around it, as a text beside other elements is, so an edit of another document saved through the endpoint names the stored value as its base instead of being refused as changed elsewhere ([caa3cb6](https://github.com/focusreactive/payload-plugins/commit/caa3cb65112e62191bce75e852d2d16c34791c84))
* **visual-editing:** say an edit on the page waits in the admin form until the document is saved ([19d9be3](https://github.com/focusreactive/payload-plugins/commit/19d9be31623daedcddf49ed8091d6b284e988ef7))
* **visual-editing:** say the whole status when the admin form takes a picked image ([a566a85](https://github.com/focusreactive/payload-plugins/commit/a566a85139499725d59d97be52ea3caed327a5b5))
* **visual-editing:** show nothing beneath a control of the page that paints itself with a background, a mask or a pseudo-element ([8b0599b](https://github.com/focusreactive/payload-plugins/commit/8b0599b7680a4f2dd76c7263339f79a708d355dd))
* **visual-editing:** show the description of a picked image from the imageDescriptionField of its media, and none when it has none ([3e36af6](https://github.com/focusreactive/payload-plugins/commit/3e36af60de8ae59441396eea4a586200b98cfe03))
* **visual-editing:** show the media picker of the page in the top layer as a manual popover, so a site widget with the highest z-index that comes later in the page, such as a chat button, no longer covers its Use selected button, and keep the highest z-index of its host for a browser without popovers ([448cbef](https://github.com/focusreactive/payload-plugins/commit/448cbef964a12fe9cc396554a516ef2916326e1e))
* **visual-editing:** show the rich text toolbar again after a press in the text that ends in a pointercancel or a context menu instead of a pointerup, as a touch selection or a right click does ([7eecf00](https://github.com/focusreactive/payload-plugins/commit/7eecf00a9b4f56caaefc5aa43bb622d7b4f6b6ba))
* **visual-editing:** show the save status by the text or image the editor edits, so it stays in sight in a preview frame taller than the part the admin shows ([1166dcf](https://github.com/focusreactive/payload-plugins/commit/1166dcfd5922f43487d2b4b7b561516d200ff7d5))
* **visual-editing:** show what lies beneath a control of the page only where the control draws nothing of its own ([77527d1](https://github.com/focusreactive/payload-plugins/commit/77527d1ca3cbd6748ce6137c58e7a822a4739ce9))
* **visual-editing:** show what lies beneath a control over the line of a label it holds for screen readers only ([1a62589](https://github.com/focusreactive/payload-plugins/commit/1a62589a2b492fbd368a51e4213d94e052303ba8))
* **visual-editing:** stack a target beneath a layer by the outermost layer of the page that holds it ([ef6f610](https://github.com/focusreactive/payload-plugins/commit/ef6f61091af2b70b04db22e4d317946c82d6bc02))
* **visual-editing:** start a new undo step of a text beside an icon when the editor moves the caret between letters typed ([f277bfb](https://github.com/focusreactive/payload-plugins/commit/f277bfbc335adaf749c959600e83120b9b449b83))
* **visual-editing:** start the overlay on a page whose script split the marker of a text into pieces, and skip the pieces instead of failing on them ([54f9b9d](https://github.com/focusreactive/payload-plugins/commit/54f9b9d003fb294a635c26bb76fe0c56c91329f4))
* **visual-editing:** stop watching the size of the very element watched for the frame under the pointer, also when the area of its target changed meanwhile ([ed7c30a](https://github.com/focusreactive/payload-plugins/commit/ed7c30a9e7acfee643a38e4e3417b3b126a7d47c))
* **visual-editing:** take a click the browser sends into a target even when the page seems to clip it, and count no clip of the body, the root of the document, an inline element or one shown as contents, whose overflow cuts nothing, so the first click on rich text never does nothing ([38f84b1](https://github.com/focusreactive/payload-plugins/commit/38f84b148402e5045eeb642b9875ea9b7222b19a))
* **visual-editing:** take a layer that paints a colour where the pointer is as drawing, such as a sticky header, the backdrop of a dialog or a banner, unless it is a tint that sits within the box of the target and is neither fixed nor sticky, and measure the text of a layer once per frame ([28fb915](https://github.com/focusreactive/payload-plugins/commit/28fb915b94cbd85ba83a3f7f41c15e0ee440105b))
* **visual-editing:** take a link address that names a host and a port without a scheme, such as localhost:3000/docs, while javascript:, data: and vbscript: in that shape stay refused ([25b7485](https://github.com/focusreactive/payload-plugins/commit/25b74851dcde7f696bdc34f74ab09c08c2707c38))
* **visual-editing:** take a link or button whose text sits in elements a template indents as the element that holds the text, counting no white space between its elements, while a control that shows more text than the field, such as a badge, is still none ([c19eee3](https://github.com/focusreactive/payload-plugins/commit/c19eee32830972cf19e826cee2874d05af9740ce))
* **visual-editing:** take a target the browser does not hit over one it hits by how the page stacks them ([caee244](https://github.com/focusreactive/payload-plugins/commit/caee2449759035668f1a58cc130ca9e924fa2e05))
* **visual-editing:** take a target the browser does not hit through a layer that ignores the pointer by its order in the page ([ce6aeb0](https://github.com/focusreactive/payload-plugins/commit/ce6aeb0df3fdffc75578691ae7b9d06172b424d6))
* **visual-editing:** take the look of the links of edited rich text from a link of the text, never from a permalink of a heading, a hidden or an empty link, so a site whose first link is an invisible heading anchor does not hide every link while it is edited ([6a78c6a](https://github.com/focusreactive/payload-plugins/commit/6a78c6aa7a4512824cccb76221be5a7c0b5e785e))
* **visual-editing:** tell the frames of the admin whether to edit visually as soon as the admin starts, and keep the mode and the frame's answer when drafts turn on ([c3c270c](https://github.com/focusreactive/payload-plugins/commit/c3c270cdd9a8c7a95f05a4a20f084489c6e6245f))
* **visual-editing:** undo and redo the typing and the deletions of a text beside an icon one step at a time, also a deletion the page stopped at the icon, and send the admin the text each step shows ([11fbb2b](https://github.com/focusreactive/payload-plugins/commit/11fbb2bd23e394fe49a554a910f8b0de6ff83095))
* **visual-editing:** wait up to three seconds for a control of the value of a field that holds no input while its value still loads, such as an upload that shows a shimmer until its document arrives, before focusing a button beside its label, and focus nothing once the user clicked or typed meanwhile ([0fa0fcc](https://github.com/focusreactive/payload-plugins/commit/0fa0fcc92f5607b00f1f7de7a81212f2b734158b))
* **visual-editing:** write an edit of a text or rich text field into the form also when the form holds no value of it, as the endpoint saves one, so a field the page shows from the fallback locale or the form emptied since is saved next to the admin too ([a91a739](https://github.com/focusreactive/payload-plugins/commit/a91a73964c5da6afe6e5889fa99c504689695362))
* **visual-editing:** write the length of a text value into its marker as a negative number after its last slot, so the page can tell a node that shows the whole value from one that shows a part of it, while older readers ignore it ([2c06115](https://github.com/focusreactive/payload-plugins/commit/2c0611526492ecfce93046dfeb2a01a5e38fc294))


### Features

* **visual-editing:** add visualEditingField and applyVisualEditingField, which mark a field the page shows without text, such as a select or a checkbox, so a click opens it in the admin ([953e574](https://github.com/focusreactive/payload-plugins/commit/953e5748fe6caebc3ba1ff9220780d056eec8a20))
* **visual-editing:** answer which documents the page shows may be edited on the page, with the label and title of each, so the page knows a document without drafts or one the editor may only read opens in the admin ([91835b2](https://github.com/focusreactive/payload-plugins/commit/91835b23210602db8e89716042ca7930f84b30da))
* **visual-editing:** call the endpoints of the plugin through the admin for the Live Preview window, which may sit on another site whose requests carry no session cookie, and send an upload through it only into the collection the endpoint names for the field ([194fa2f](https://github.com/focusreactive/payload-plugins/commit/194fa2ff98065bb20d00e06d49860df4cf9a30d5))
* **visual-editing:** edit on the page next to the admin the fields of a document no open form takes, such as a header or a related document, and open in the admin a document without drafts, one the editor may only read, one a drawer holds, or every other document when the site sets otherDocuments to admin ([00187e9](https://github.com/focusreactive/payload-plugins/commit/00187e912b4d66499519beec77750c576f09c756))
* **visual-editing:** float the rich text toolbar over selected text as Payload's inline toolbar does, with its block type dropdown, every text format the field allows, its icons and a link popover that edits the address and the new tab choice ([21e2344](https://github.com/focusreactive/payload-plugins/commit/21e234421f074d7ff1f5c7e70521cece9c56ec4a))
* **visual-editing:** keep on the page which forms the admin told of, so an edit of a document is routed to the open form, to the admin when a drawer holds it, or to the endpoint ([79bb7b1](https://github.com/focusreactive/payload-plugins/commit/79bb7b170ca8cdc69475c4c63ee190686768e9fe))
* **visual-editing:** name on the edit badge the document a target belongs to when it is not the document of the open form, with documentBadge, documentLabel and document to choose which documents are named and how ([c164376](https://github.com/focusreactive/payload-plugins/commit/c164376c3330682a1dc41d37dbaf7a2b4cadca52))
* **visual-editing:** name the option for the address of a replaced image buildImageUrl, as buildAdminEditUrl ([25d8226](https://github.com/focusreactive/payload-plugins/commit/25d82267c38cdcec1e59965d4dc6bd428e503544))
* **visual-editing:** open a field of a row in the admin by the key of its row, so a link still finds the row once the rows moved, and focus a field of a document a drawer of the admin holds in that drawer instead of a new tab ([ad0211e](https://github.com/focusreactive/payload-plugins/commit/ad0211e217889f77b9e2ab80e5377b3acf232c92))
* **visual-editing:** open the picker of the plugin for Replace image in the frame of Live Preview too, as in the pop-up window, listing and uploading through the admin and posting the picked media to the form, which holds it until the document is saved, instead of opening Payload's list drawer in the admin ([b923a2e](https://github.com/focusreactive/payload-plugins/commit/b923a2e5e1ad5a1c430d3ec31e5be904116f0e0d))
* **visual-editing:** reach the rich text toolbar from the keyboard with Alt+F10, move among its controls with Tab and go back to the text at its selection with Escape ([fdf28e4](https://github.com/focusreactive/payload-plugins/commit/fdf28e49084983b2395bced05678a3f545138076))
* **visual-editing:** replace an image that the page renders with only the alt of its media, through the imageDescriptionField option ([9bf17f7](https://github.com/focusreactive/payload-plugins/commit/9bf17f7f8732504b4a03fbe45c2f2c15cb362dbd))
* **visual-editing:** report a document the page saved through the admin to Payload as an update, as a save in a drawer is, so the preview page refreshes, the labels of relationships follow and the page hears the save of that document ([a4362c9](https://github.com/focusreactive/payload-plugins/commit/a4362c9641a21ce13e6078e01014cd16a35c3b5e))
* **visual-editing:** route each edit by its document, into the form that takes its document or else through the endpoint the admin calls, and keep the route an edit began with; the admin now tells its forms when the page announces itself instead of being asked ([6579dd6](https://github.com/focusreactive/payload-plugins/commit/6579dd63ab6b357054e23f1a6d3622fa872b5884))
* **visual-editing:** say which document a save went into as a draft, with a link that opens it in the admin to publish it, and keep that status a little longer ([e8ac1e7](https://github.com/focusreactive/payload-plugins/commit/e8ac1e7391c118b1d481b4d7b584c102f8537093))
* **visual-editing:** show a replaced image at the address the site gives with the imageSrc option ([6b9290b](https://github.com/focusreactive/payload-plugins/commit/6b9290bb43ea89cdd4c556e29fe2a4475aea3ff0))
* **visual-editing:** tell the preview page which document the open form takes edits of and which other forms, such as one in a drawer, are open, when it starts to listen, when the page asks and whenever a form opens or closes ([82d7f42](https://github.com/focusreactive/payload-plugins/commit/82d7f420e1bf23a96f05ea089f7c22fc8d201789))


### Performance Improvements

* **visual-editing:** read only the field of the latest versions to find a row another editor removed ([4c5b055](https://github.com/focusreactive/payload-plugins/commit/4c5b0557ced504f466d76531df3a0e6cdedea8ac))
* **visual-editing:** read whether a target is shown once a frame for the resting frames and the targets beneath the pointer ([2c700d2](https://github.com/focusreactive/payload-plugins/commit/2c700d288cc607e9f2a089cfc1dede333719f78b))

## @focus-reactive/payload-plugin-visual-editing [1.7.2](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.7.1...@focus-reactive/payload-plugin-visual-editing@1.7.2) (2026-11-27)


### Bug Fixes

* **visual-editing:** keep the edit badge in sight and frame fill images ([c3b0686](https://github.com/focusreactive/payload-plugins/commit/c3b06864004d9d8e068e7090b6ec3c8c8954ae07))

## @focus-reactive/payload-plugin-visual-editing [1.7.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.7.0...@focus-reactive/payload-plugin-visual-editing@1.7.1) (2026-11-24)

# @focus-reactive/payload-plugin-visual-editing [1.7.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.6.0...@focus-reactive/payload-plugin-visual-editing@1.7.0) (2026-11-24)


### Bug Fixes

* **visual-editing:** add no empty line after a line break that ends a block of edited rich text ([c8f65e5](https://github.com/focusreactive/payload-plugins/commit/c8f65e5612871e14198e209f5a784a9d17ce046f))
* **visual-editing:** answer a request the field edit endpoint cannot read with a reason of its own ([6883ec2](https://github.com/focusreactive/payload-plugins/commit/6883ec23107897575a325f5f67f5c82f20853212))
* **visual-editing:** base every save of a field on what its last save stored, so the second pause of a later edit of a field on a page of its own is no longer refused as changed elsewhere ([7ec943a](https://github.com/focusreactive/payload-plugins/commit/7ec943adeb8492f50a2516d0b95fab33fa9baea7))
* **visual-editing:** decide in one module whether an edit goes to the admin or the endpoint, and keep a picked image on the route it began with, so its Retry never posts a media id to an admin window that appeared since ([c2bc078](https://github.com/focusreactive/payload-plugins/commit/c2bc0785c17d0a737dbfd3d939bdeec75f522cfc))
* **visual-editing:** draw the frames, badge, toolbar and toggle where content is drawn on a page with CSS zoom ([e22769a](https://github.com/focusreactive/payload-plugins/commit/e22769a772a2b878e166d5b42f3e71f1dd57f240))
* **visual-editing:** drop a rich text state the admin answers after its time limit, once the page opened the field instead ([ed334f1](https://github.com/focusreactive/payload-plugins/commit/ed334f13a76ace9b79e9e63d387963224d7be3b4))
* **visual-editing:** edit a line of text on a click anywhere in its block without moving its lines, leave a click beside the text of a control to the page, and save through the endpoint in a tab the admin opened but never talks to ([238ed01](https://github.com/focusreactive/payload-plugins/commit/238ed0126deafcad648cfbff776518863f0bce95))
* **visual-editing:** edit rich text in a copy of the chain of elements down to the one that holds the rendered nodes ([c607241](https://github.com/focusreactive/payload-plugins/commit/c607241e502c9328f44f27e7e67337d153d9f6ad))
* **visual-editing:** edit rich text in the direction of the site, not the one Lexical writes ([d0657a6](https://github.com/focusreactive/payload-plugins/commit/d0657a6134515738d9ce0dd905f73f5fe4880ac0))
* **visual-editing:** free an image whose pick the admin never answered ([31bf595](https://github.com/focusreactive/payload-plugins/commit/31bf595b4b948a9788680d910f1446e6ee14b9b0))
* **visual-editing:** give the _meta of an upload or a related document in a row the key of its field, so its image can be replaced on the page ([ff33695](https://github.com/focusreactive/payload-plugins/commit/ff33695841f36109711f11c697ef968d3303f6e0))
* **visual-editing:** keep a text or email field on one line while it is edited on the page ([ef6cd63](https://github.com/focusreactive/payload-plugins/commit/ef6cd63afcb9de60e81191775e87871f0bbcfdc4))
* **visual-editing:** keep an upload field with filter options off the page and count a hooked value as saved ([ead157b](https://github.com/focusreactive/payload-plugins/commit/ead157bb937861715d3561ff9f398787e0196aad))
* **visual-editing:** keep both of two saves of one top-level field, refuse an image replaced over a field changed elsewhere, and list no media for a user who may not update the document ([f86c5e1](https://github.com/focusreactive/payload-plugins/commit/f86c5e1b14dd7b21630189c6a9202958a5127a17))
* **visual-editing:** keep inline edits safe and saved ([271928e](https://github.com/focusreactive/payload-plugins/commit/271928ea1a0435c8643ee4eacb239c8177371b46))
* **visual-editing:** keep locks, locales and nested markup safe while text is edited on the page ([8f64fb4](https://github.com/focusreactive/payload-plugins/commit/8f64fb4849ba14553f776ad6da3542def11251c4))
* **visual-editing:** keep the focus inside the media picker after load more and an upload, and keep the size of the dialog ([20e2fc5](https://github.com/focusreactive/payload-plugins/commit/20e2fc5f380d4488b0d3eb21f0b6b2f87c2d5aa6))
* **visual-editing:** keep the list icons and italic of rich text while it is edited, show the toolbar for the whole edit and turn a markdown prefix into its block ([f4b8bf4](https://github.com/focusreactive/payload-plugins/commit/f4b8bf47609923faaac13f73a51ec6d2da636282))
* **visual-editing:** keep the nodes a page cannot edit as they are stored, validate every edited node and link, and compare a saved state by what it holds ([35fb02e](https://github.com/focusreactive/payload-plugins/commit/35fb02e251f10b072ce96e5a8dd0bf8de715a689))
* **visual-editing:** keep the Replace image button in the part of the image that is in the window ([c4d7b6f](https://github.com/focusreactive/payload-plugins/commit/c4d7b6f94c9722dbb616245622bbfcedfb1ef8a1))
* **visual-editing:** keep the route of an edit while the form holds it, so a Retry after the form refused it goes where the edit began ([c0c02b2](https://github.com/focusreactive/payload-plugins/commit/c0c02b2c447bdddf9623c78b9fb9bdacbb0bb34e))
* **visual-editing:** keep the save route an edit began with until it ends ([fb22169](https://github.com/focusreactive/payload-plugins/commit/fb22169c2524169c904a62feb0cb6b9036d8fb03))
* **visual-editing:** leave the admin form where it is when an edit on the page begins ([60eda9b](https://github.com/focusreactive/payload-plugins/commit/60eda9bfed6aefd4782b890f68b5c2e766273641))
* **visual-editing:** let Retry ask the admin again for a refused image pick, and show no status for a refused drawer ([c5b2786](https://github.com/focusreactive/payload-plugins/commit/c5b2786009b470f64454a11135d10731e718aa62))
* **visual-editing:** list the media of a collection without timestamps by id ([997cd39](https://github.com/focusreactive/payload-plugins/commit/997cd3905bd14f5234848c736f5e341ba4345834))
* **visual-editing:** name the value the form was given as sent before when the admin window closes during an edit, so its save through the endpoint is not refused as changed elsewhere ([7d9a62c](https://github.com/focusreactive/payload-plugins/commit/7d9a62c0380413aa292333e978ecfad6557898e8))
* **visual-editing:** never let an older save of a field land after a newer one when the page is hidden ([f837bb7](https://github.com/focusreactive/payload-plugins/commit/f837bb7ef846d974ca1c1a8cfddd7b62a62f01e5))
* **visual-editing:** open one media drawer at a time and tell the page when a pick is cancelled ([79b1815](https://github.com/focusreactive/payload-plugins/commit/79b1815346b1c79ba06fc818ef677f0e500765c7))
* **visual-editing:** outline the twin of an edited rich text in the accent also under the pointer ([a51af5b](https://github.com/focusreactive/payload-plugins/commit/a51af5b9d1656067612566f939c2a0ae6556ef64))
* **visual-editing:** put a failed image back, count a pick as an unsaved edit and keep the keys of the picker ([8a83559](https://github.com/focusreactive/payload-plugins/commit/8a83559558cc7126339cdaa81fc06c744086f36d))
* **visual-editing:** read the refusal of the media options endpoint by its reason, as field edits are read ([4a47d5a](https://github.com/focusreactive/payload-plugins/commit/4a47d5acf25ada91c2daea70358cee80d907e537))
* **visual-editing:** refuse a save from the page over a field that was changed elsewhere since the page showed it ([17071d1](https://github.com/focusreactive/payload-plugins/commit/17071d11d22f7dcd0be60f804eff8726af61bb77))
* **visual-editing:** release the admin window pinned for an edit once a new edit begins and nothing of its field is unsaved ([8cbf3bc](https://github.com/focusreactive/payload-plugins/commit/8cbf3bc888e6db36c74f7acf951370cebfbca279))
* **visual-editing:** release the route of an image once its pick in the drawer is cancelled or outlives its time limit ([1f5fb08](https://github.com/focusreactive/payload-plugins/commit/1f5fb0840c16abd6d508d579303e2faa5f2e67fb))
* **visual-editing:** save a global without its fallback locale, confirm the write and refuse a form that cannot change ([ccfac1b](https://github.com/focusreactive/payload-plugins/commit/ccfac1b6a26b5961479f0e78cfe779a786dc98ac))
* **visual-editing:** save an edit of a document whose drafts do not autosave once, when the edit ends ([376df55](https://github.com/focusreactive/payload-plugins/commit/376df55f494faeec8b1244048fa06da95513e908))
* **visual-editing:** save every kind of line break pasted into a single-line field as a space ([c979e5b](https://github.com/focusreactive/payload-plugins/commit/c979e5bb65b232d1ac653bfa6d69b2903ff1b7f9))
* **visual-editing:** say a picked image is unsaved only once it is on its way, so its Retry keeps the route the pick began with until the save starts ([60a149f](https://github.com/focusreactive/payload-plugins/commit/60a149fcdc3a6c55770661a4f550222bf4b65e6a))
* **visual-editing:** say saved once the endpoint saved a field the closed admin window never saved ([c6fe078](https://github.com/focusreactive/payload-plugins/commit/c6fe0786e461b19ef3347a288d9df5967c76b3c6))
* **visual-editing:** say why a save was refused, keep a failure on screen while another field is edited and save nothing on Escape before a text was sent ([8182af9](https://github.com/focusreactive/payload-plugins/commit/8182af92393b7bad3b8bd160e39175026ffb0aaf))
* **visual-editing:** send every save at once again when the page is left, now that the endpoint saves the edits of one document one after the other ([f1d076a](https://github.com/focusreactive/payload-plugins/commit/f1d076a4ac18274aac97bc06f9bdb2d7b03490ef))
* **visual-editing:** send the reason of a refusal from the admin and show it as the endpoint's ([1fefe2d](https://github.com/focusreactive/payload-plugins/commit/1fefe2dcc779445032169737e74a3a6586bfb4bc))
* **visual-editing:** show the spaces and line breaks of rich text as the site shows them while it is edited ([7f6b665](https://github.com/focusreactive/payload-plugins/commit/7f6b665638e747c8354f545489273b2d07ceb73f))
* **visual-editing:** take the origin of the window the page hears the admin in when no admin origin is given ([75f4d6f](https://github.com/focusreactive/payload-plugins/commit/75f4d6f29f447c9606d415d3096db45ecc547acf))
* **visual-editing:** wrap the toggle in a narrow window and show the switch of editing on the page by a dot, not by the colour of its text ([a89c121](https://github.com/focusreactive/payload-plugins/commit/a89c12137466696d83f5cfec92711370c27327eb))


### Features

* **visual-editing:** answer the draft state of a rich text field and save a state the page edited ([91230a2](https://github.com/focusreactive/payload-plugins/commit/91230a285e2875e767b4c7451a3c9f2290ff11bc))
* **visual-editing:** answer the rich text state of the open form and write an edited state into it ([f4d87f3](https://github.com/focusreactive/payload-plugins/commit/f4d87f31b2adf3c1b5c8035e85d8f3e61e47acc6))
* **visual-editing:** delete a fixed node of rich text on the page in two steps, save a page of its own when the edit ends, and show the twin and the caret as the site rendered them ([3e4c4d2](https://github.com/focusreactive/payload-plugins/commit/3e4c4d2584a2daa4c23819e890b2ec1917c114ef))
* **visual-editing:** document editing on the page and turn it on in the cms app ([4b7a661](https://github.com/focusreactive/payload-plugins/commit/4b7a6613912c5c81a5a85ff5051fe6c7314e90b3))
* **visual-editing:** edit on the page by default, without the Edit on page switch ([6b06c4f](https://github.com/focusreactive/payload-plugins/commit/6b06c4f9adbb0531d5b86c137c81c075368d575f))
* **visual-editing:** edit plain text on the page, with a switch in the toggle ([a02a78d](https://github.com/focusreactive/payload-plugins/commit/a02a78dcec98dc9bfa660566a9aa575764292e49))
* **visual-editing:** edit rich text on the page in a twin of its wrapper, with lexical loaded on the first edit ([02fcb1d](https://github.com/focusreactive/payload-plugins/commit/02fcb1d9a8eed5e21fcaae71f3317206bf1896ad))
* **visual-editing:** keep the state a rich text edit began with in the admin until the page says the edit ended ([db70556](https://github.com/focusreactive/payload-plugins/commit/db70556435b9834b1f2c2ac09dd3404c2da97dcd))
* **visual-editing:** load the rich text editor through an entry a site opts into, take the first click, keep fixed nodes and allowed formats on the page ([afcea99](https://github.com/focusreactive/payload-plugins/commit/afcea99359154701474db33acf201fce47ecf0f1))
* **visual-editing:** name the collection of an upload field that holds one document ([388dbc6](https://github.com/focusreactive/payload-plugins/commit/388dbc63f40199927fc688e2dfb2768d30b746ab))
* **visual-editing:** offer an action of a target as a button in the overlay layer ([e20e8ea](https://github.com/focusreactive/payload-plugins/commit/e20e8eaa2257d9abd993f1fdcc409a3f43f847b3))
* **visual-editing:** pick media in the admin for an image of the preview page ([50096c7](https://github.com/focusreactive/payload-plugins/commit/50096c7de733e42aa74e805e5a58844d7cc75286))
* **visual-editing:** replace an image from the page, through the admin or a picker of its own ([04d79cf](https://github.com/focusreactive/payload-plugins/commit/04d79cfdec814ee8e774a44d904ab71209ffaa86))
* **visual-editing:** save a media document into an upload field and list the media it can take ([146f47f](https://github.com/focusreactive/payload-plugins/commit/146f47f568f17a10bcd3d0fc191214a4c0a048f1))
* **visual-editing:** save a text edit of the page into the draft through an endpoint ([5d4cb52](https://github.com/focusreactive/payload-plugins/commit/5d4cb523c2e575d56d87f3a613ba67470a1327ec))
* **visual-editing:** show a selected placeholder, the formats of the first selected text and the link a toolbar field applied ([08b1145](https://github.com/focusreactive/payload-plugins/commit/08b1145ba52c5d2990897ed92b540e92923477b9))
* **visual-editing:** show the field in the form while it is edited on the page ([c07ffd7](https://github.com/focusreactive/payload-plugins/commit/c07ffd73521b7dbb7321459620e644e6ff6ffb5d))
* **visual-editing:** start the toggle on Hover where the site offers editing on the page ([851c39f](https://github.com/focusreactive/payload-plugins/commit/851c39f19203c379d5bceddee365658325e556df))
* **visual-editing:** take an edited rich text state that leaves out fixed nodes, matched to the shown ones as they serialise ([0b7f8d5](https://github.com/focusreactive/payload-plugins/commit/0b7f8d51f35ffb62124822164980c063bcc90d7a))
* **visual-editing:** tell which documents the admin holds a form of and which elements the page marked ([ad9f028](https://github.com/focusreactive/payload-plugins/commit/ad9f028eecbf4e2cb11cee8de08810e3c0052093))
* **visual-editing:** write a text edit of the preview page into the open form ([7eac8a0](https://github.com/focusreactive/payload-plugins/commit/7eac8a0d81108067643367bb5fdebc14bdbbd9d4))

# @focus-reactive/payload-plugin-visual-editing [1.6.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.5.0...@focus-reactive/payload-plugin-visual-editing@1.6.0) (2026-11-18)


### Features

* **visual-editing:** keep frames and the edit badge under elements marked data-ve-cover ([d8b1ab9](https://github.com/focusreactive/payload-plugins/commit/d8b1ab930aeacadf2579ff29c53c577299ccc22c))

# @focus-reactive/payload-plugin-visual-editing [1.5.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.4.0...@focus-reactive/payload-plugin-visual-editing@1.5.0) (2026-11-18)


### Features

* **visual-editing:** announce opened fields with a cancelable payload:open-field event ([8a82382](https://github.com/focusreactive/payload-plugins/commit/8a82382b7d876e09a9cf5b7813e7b4f3b54c2bc9))

# @focus-reactive/payload-plugin-visual-editing [1.4.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.3.0...@focus-reactive/payload-plugin-visual-editing@1.4.0) (2026-11-17)


### Features

* **visual-editing:** frame targets as one box, move the toggle to the top and let it be dragged, reveal the admin field by its own border ([f17e341](https://github.com/focusreactive/payload-plugins/commit/f17e34120c48ffe06cb2a03c828c49bd74494ea6))
* **visual-editing:** restyle the mode toggle and edit badge to match the Payload admin ([125d67c](https://github.com/focusreactive/payload-plugins/commit/125d67c2b22c3dfaf4a5e27775681e4c1644e403))
* **visual-editing:** violet accent by default, configurable with accentColor ([1215730](https://github.com/focusreactive/payload-plugins/commit/1215730a7f4714d8abd3dc345612f4253428b806))

# @focus-reactive/payload-plugin-visual-editing [1.3.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.2.0...@focus-reactive/payload-plugin-visual-editing@1.3.0) (2026-11-17)


### Bug Fixes

* **visual-editing:** clean dist before a build ([f431ca5](https://github.com/focusreactive/payload-plugins/commit/f431ca505a1b17ad8ba0bffc95e494ba40e3c617))
* **visual-editing:** clean markers from every attribute, head and pages without an overlay ([55c1877](https://github.com/focusreactive/payload-plugins/commit/55c1877105511626114e9c7c73c56f43530ae6e6))
* **visual-editing:** keep a field on an element whose text a site script splits ([24b8ff2](https://github.com/focusreactive/payload-plugins/commit/24b8ff2dacd39dfbc407453dfc34a96cb2560c82))
* **visual-editing:** mark number ranges and text that starts with a hash ([fd7301f](https://github.com/focusreactive/payload-plugins/commit/fd7301f900dd6b46bd558eb81fd63f2e22761292)), closes [#1](https://github.com/focusreactive/payload-plugins/issues/1) [#1](https://github.com/focusreactive/payload-plugins/issues/1)
* **visual-editing:** move through the mode toggle with the arrow keys ([a172a39](https://github.com/focusreactive/payload-plugins/commit/a172a399f11bfbbf2d2995e987264bfb2f8bc220))
* **visual-editing:** open veFocus links on the admin origin, wait for the field to render ([4c10f96](https://github.com/focusreactive/payload-plugins/commit/4c10f96be837aaeb8570298fa6ed6923e13fe60c))
* **visual-editing:** run in the window Payload opens for live preview ([04221e1](https://github.com/focusreactive/payload-plugins/commit/04221e1ca54a6ffa9e7318ba9fc40ef0b76addd0))


### Features

* **visual-editing:** add a ./dom entry for pages without React ([a5d55e6](https://github.com/focusreactive/payload-plugins/commit/a5d55e6822290c8fcf94f56edbdda5f733a325e2))
* **visual-editing:** default page instantPreview to true and payloadApi to adminOrigin/api ([c70b8ac](https://github.com/focusreactive/payload-plugins/commit/c70b8ac0e560c5e26c93ef39a739bd454617c6ab))
* **visual-editing:** render unsaved rich text for pages on another origin ([6687aa9](https://github.com/focusreactive/payload-plugins/commit/6687aa98f38d863c1e366855070ec40ac472fa43))
* **visual-editing:** show an unsaved rich text structure before the server answers ([8c200e2](https://github.com/focusreactive/payload-plugins/commit/8c200e2d90a89908c3fa74fe35ec2278e917e25f))
* **visual-editing:** take clicks from another origin, mark REST and GraphQL draft reads ([bac3611](https://github.com/focusreactive/payload-plugins/commit/bac3611bfbad335bafe9a082e11e8e56b1383606))


### Performance Improvements

* **visual-editing:** write a marker as a short list instead of a named object ([473856d](https://github.com/focusreactive/payload-plugins/commit/473856dc6cefe639b6c6809b256d40d74d2f27b2))

# @focus-reactive/payload-plugin-visual-editing [1.2.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.1.1...@focus-reactive/payload-plugin-visual-editing@1.2.0) (2026-11-12)


### Features

* **visual-editing:** instant live preview of text and rich text structure ([ed31d04](https://github.com/focusreactive/payload-plugins/commit/ed31d04da6a5948b4aacdb1315aaccfa301b283f))

## @focus-reactive/payload-plugin-visual-editing [1.1.1](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.1.0...@focus-reactive/payload-plugin-visual-editing@1.1.1) (2026-11-12)


### Bug Fixes

* **visual-editing:** keep double-clicks on highlighted links in the preview ([2d30946](https://github.com/focusreactive/payload-plugins/commit/2d30946d5f7cbe616979a1dd61f69305b3d4e2b6))
* **visual-editing:** keep text selection working on highlighted elements ([423ad57](https://github.com/focusreactive/payload-plugins/commit/423ad57208e094c26eed91c0a26af0829b2a60fc))
* **visual-editing:** open the field on a click on the highlighted element ([b743a5b](https://github.com/focusreactive/payload-plugins/commit/b743a5bae75c8f442473b20b8aed0b732d67ef5f))

# @focus-reactive/payload-plugin-visual-editing [1.1.0](https://github.com/focusreactive/payload-plugins/compare/@focus-reactive/payload-plugin-visual-editing@1.0.0...@focus-reactive/payload-plugin-visual-editing@1.1.0) (2026-10-05)


### Features

* **visual-editing:** let visual editing stega only the reads that ask for it ([cae953e](https://github.com/focusreactive/payload-plugins/commit/cae953e3e904c62909d9c4836ba7a0ec9d72116a))
