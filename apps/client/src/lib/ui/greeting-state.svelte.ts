/** How long the greeting stays before it goes away by itself. */
export const GREETING_DURATION_MS = 6000

/** The greeting shown on arrival (#336): one at a time, gone by itself or when dismissed. */
function createGreetingState() {
  let message = $state<string | undefined>()
  let dismissTimer: ReturnType<typeof setTimeout> | undefined

  return {
    get message(): string | undefined {
      return message
    },
    show(text: string): void {
      message = text
      clearTimeout(dismissTimer)
      dismissTimer = setTimeout(() => {
        message = undefined
      }, GREETING_DURATION_MS)
    },
    dismiss(): void {
      clearTimeout(dismissTimer)
      message = undefined
    },
  }
}

export const greetingState = createGreetingState()
