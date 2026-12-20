import { useCallback } from "react"
import type { Action, PlayerView, RoomView } from "../../../shared/protocol"
import { useConfirm } from "../components/ConfirmDialog"
import { useToast } from "../components/Toasts"
import { sendAction } from "../socket"

export function nameOf(view: RoomView, id: string): string {
  return view.players.find((p) => p.id === id)?.name ?? "?"
}

/** Players sorted by score, highest first. Departed players after active ones on equal scores. */
export function standings(players: PlayerView[]): PlayerView[] {
  return [...players].sort((a, b) => b.score - a.score || Number(a.left) - Number(b.left))
}

/**
 * Returns a function that sends an action, optionally after a confirmation dialog,
 * and shows the server's error message if it fails. Resolves to true on success.
 */
export function useAction() {
  const toast = useToast()
  const confirm = useConfirm()
  return useCallback(
    async (action: Action, confirmation?: { message: string; confirmLabel?: string; danger?: boolean }) => {
      if (confirmation && !(await confirm(confirmation.message, confirmation))) return false
      const res = await sendAction(action)
      if (!res.ok) toast(res.error, true)
      return res.ok
    },
    [toast, confirm],
  )
}
