/**
 * Shared reactive UI state for the emoji reaction tray and picker modal so the media-controls
 * tray and the catalog dialog (delivered separately) stay synchronized.
 */
function createReactionUiState() {
  let trayOpen = $state(false)
  let pickerOpen = $state(false)

  return {
    get trayOpen(): boolean {
      return trayOpen
    },
    get pickerOpen(): boolean {
      return pickerOpen
    },
    openTray(): void {
      trayOpen = true
    },
    closeTray(): void {
      trayOpen = false
    },
    toggleTray(): void {
      trayOpen = !trayOpen
    },
    openPicker(): void {
      trayOpen = false
      pickerOpen = true
    },
    closePicker(): void {
      pickerOpen = false
    },
  }
}

export const reactionUiState = createReactionUiState()
