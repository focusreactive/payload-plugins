# Translation providers

A provider receives the values of one document and returns them translated. Build one from a single function that asks a model.

## Any model, from one function

```ts
import { createTranslationProvider } from '@focus-reactive/payload-plugin-translator'

const provider = createTranslationProvider({
  askModel: async ({ systemPrompt, userContent, responseSchema }) => {
    const reply = await myService.chat({ systemPrompt, userContent, schema: responseSchema })
    return reply.text // the raw reply; the plugin parses and checks it
  },
  systemPrompt: ({ sourceLng, targetLng, defaultPrompt, document }) =>
    `${defaultPrompt}\nUse formal register. Keep product names in ${sourceLng}.`,
})
```

Send the request as given: the prompt and the schema are already built, and `userContent` is opaque. `systemPrompt` replaces the instruction sent with every request; `defaultPrompt` is the one the plugin would have sent, so you can extend it, and `document` is `{ kind: 'collection', collection, id }` or `{ kind: 'global', global }`; narrow on `kind`. The plugin still appends its formatting instruction when rich text travels.

## Call budget

`capabilities.callBudget` says what one call to your model can carry: `{ maxCharacters, maxEntries }`. A document larger than that is split across several calls, up to `providerCallConcurrency` at once. Without it every document goes in one call, and a large one can time out or overflow the model's schema limit.

`OPENAI_CALL_BUDGET.json_schema` and `OPENAI_CALL_BUDGET.json_object` are defaults measured against `gpt-5.4-mini`, not your model. `assertCallBudgetIsHonest` from `@focus-reactive/payload-plugin-translator/testing` checks a budget against the model you ship.

## OpenAI and compatible gateways

`askOpenAI` takes a client you construct (the OpenAI SDK, Azure OpenAI, OpenRouter, a proxy), so the SDK version is yours.

```ts
createTranslationProvider({
  askModel: askOpenAI({
    client: new OpenAI({
      apiKey: process.env.OPENROUTER_API_KEY,
      baseURL: 'https://openrouter.ai/api/v1',
      timeout: 60_000,
    }),
    params: { model: 'anthropic/claude-sonnet-4.5', temperature: 0 },
    structuredOutput: 'json_object',
  }),
  capabilities: { callBudget: OPENAI_CALL_BUDGET.json_object },
})
```

`params` is the request body minus messages and response format. Nothing is defaulted, since several models reject sampling parameters. Set the client's `timeout`: the SDK's own default is ten minutes.

`structuredOutput: 'json_schema'` (default) makes a compliant model unable to drop a value, but older models and some gateways reject it. `'json_object'` declares no schema; a dropped value then surfaces as a failure.

## Errors

A provider failure that reaches `onFailed` carries a `code`. Match on it, not on a class:

| `code` | Meaning |
| --- | --- |
| `no-content` | the model returned an empty reply |
| `unparseable-reply` | the reply was not the JSON asked for |
| `key-set-mismatch` | nothing in the reply could be applied to the document |
| `transport` | the call itself failed; the original error is on `cause` |
| `config` | the provider is misconfigured, such as a rejected response schema; the original is on `cause` |

A provider you write may throw any `Error`, or one carrying a `code` from `TranslationFailureCode` (exported from `/provider`).

## Testing without a network

A provider that answers with its own request translates nothing, reaches nothing and needs no key:

```ts
const fake = createTranslationProvider({
  askModel: async ({ userContent }) => userContent,
})
```

## Writing a provider by hand

Implement `TranslationProvider` directly only when you need full control. The types and the rich-text segment helpers (`encodeSegments`, `decodeSegments`, `canEncodeSegments`) come from `@focus-reactive/payload-plugin-translator/provider`.
