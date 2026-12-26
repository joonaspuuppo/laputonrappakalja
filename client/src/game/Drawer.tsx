import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core"
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
import { useEffect, useState } from "react"
import QRCode from "qrcode"
import type { PlayerView, RoomSettings, RoomView } from "../../../shared/protocol"
import { useConfirm } from "../components/ConfirmDialog"
import Rules from "../components/Rules"
import About from "../components/About"
import SettingsForm from "../components/SettingsForm"
import { useToast } from "../components/Toasts"
import { useTheme } from "../theme"
import Standings from "./Standings"
import { useAction } from "./util"

interface Props {
  view: RoomView
  open: boolean
  onClose: () => void
  onLeave: () => void
}

type Section = "scores" | "players" | "invite" | "settings" | "rules" | "about"

export default function Drawer({ view, open, onClose, onLeave }: Props) {
  const act = useAction()
  const confirm = useConfirm()
  const [theme, setTheme] = useTheme()
  const [section, setSection] = useState<Section | null>(view.settings.scoring ? "scores" : "players")

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose()
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, onClose])

  const toggle = (s: Section) => setSection(section === s ? null : s)

  return (
    <>
      <div className={`drawer-backdrop${open ? " open" : ""}`} onClick={onClose} />
      <aside className={`drawer${open ? " open" : ""}`} aria-hidden={!open} aria-label="Valikko">
        <div className="drawer-header">
          <span className="drawer-title">Rappakalja</span>
          <label className="toggle theme-toggle">
            <input
              type="checkbox"
              aria-label="Tumma tila"
              checked={theme === "dark"}
              onChange={(e) => setTheme(e.target.checked ? "dark" : "light")}
            />
            <span className="toggle-switch" aria-hidden="true" />
          </label>
          <button className="icon-button" onClick={onClose} aria-label="Sulje valikko">
            ✕
          </button>
        </div>
        <div className="drawer-body">
          {view.settings.scoring && (
            <DrawerSection title="Pisteet" open={section === "scores"} onToggle={() => toggle("scores")}>
              <Standings view={view} />
            </DrawerSection>
          )}
          <DrawerSection title="Pelaajat" open={section === "players"} onToggle={() => toggle("players")}>
            <PlayerOrder view={view} />
          </DrawerSection>
          <DrawerSection title="Kutsu" open={section === "invite"} onToggle={() => toggle("invite")}>
            <Invite code={view.code} />
          </DrawerSection>
          <DrawerSection title="Asetukset" open={section === "settings"} onToggle={() => toggle("settings")}>
            <p className="muted small">Muutokset tulevat voimaan seuraavalla kierroksella.</p>
            <RoomSettingsEditor settings={view.settings} />
          </DrawerSection>
          <DrawerSection title="Säännöt" open={section === "rules"} onToggle={() => toggle("rules")}>
            <Rules settings={view.settings} />
          </DrawerSection>
          <DrawerSection title="Tietoja" open={section === "about"} onToggle={() => toggle("about")}>
            <About />
          </DrawerSection>

          <div className="drawer-actions">
            {view.me === view.hamyId && (view.phase === "idle" || view.phase === "writing" || view.phase === "checking") && (
              <button
                className="btn btn-secondary btn-block"
                onClick={async () => {
                  const next = "Vuoro siirtyy seuraavalle pelaajalle."
                  const ok = await act(
                    { type: "skipTurn" },
                    {
                      message:
                        view.phase === "idle"
                          ? `Ohitetaanko hämyvuorosi? ${next}`
                          : `Ohitetaanko hämyvuorosi? Kierroksen selitykset hylätään. ${next}`,
                      confirmLabel: "Ohita vuoro",
                    },
                  )
                  if (ok) onClose()
                }}
              >
                Ohita hämyvuoroni
              </button>
            )}
            {view.phase !== "gameOver" && (
              <button
                className="btn btn-secondary btn-block"
                onClick={async () => {
                  const ok = await act(
                    { type: "endGame" },
                    { message: "Haluatko varmasti lopettaa pelin kaikilta?", confirmLabel: "Lopeta peli", danger: true },
                  )
                  if (ok) onClose()
                }}
              >
                Lopeta peli
              </button>
            )}
            <button
              className="btn btn-danger-outline btn-block"
              onClick={async () => {
                const ok = await confirm("Haluatko varmasti poistua pelistä? Pisteesi säilyvät, jos liityt myöhemmin samalla nimellä.", {
                  confirmLabel: "Poistu",
                  danger: true,
                })
                if (!ok) return
                onLeave()
                await act({ type: "leave" })
              }}
            >
              Poistu pelistä
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}

/** Edits a draft of the room settings; nothing changes for others until the player confirms. */
function RoomSettingsEditor({ settings }: { settings: RoomSettings }) {
  const act = useAction()
  const [draft, setDraft] = useState(settings)
  const serverKey = JSON.stringify(settings)
  // Start over from the server's settings whenever they change (saved here or by someone else).
  useEffect(() => setDraft(JSON.parse(serverKey)), [serverKey])
  const changed = JSON.stringify(draft) !== serverKey

  return (
    <div className="stack-small">
      <SettingsForm settings={draft} onChange={(change) => setDraft({ ...draft, ...change })} />
      {changed && (
        <div className="settings-actions">
          <button className="btn btn-secondary btn-small" onClick={() => setDraft(settings)}>
            Peru
          </button>
          <button
            className="btn btn-primary btn-small"
            onClick={() =>
              act(
                { type: "updateSettings", settings: draft },
                {
                  message: "Muutetaanko asetuksia kaikille pelaajille? Muutokset tulevat voimaan seuraavalla kierroksella.",
                  confirmLabel: "Muuta asetuksia",
                },
              )
            }
          >
            Tallenna asetukset
          </button>
        </div>
      )}
    </div>
  )
}

function DrawerSection({ title, open, onToggle, children }: { title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
  return (
    <section className={`drawer-section${open ? " open" : ""}`}>
      <button className="drawer-section-title" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <span className="chevron" aria-hidden="true">
          ›
        </span>
      </button>
      {open && <div className="drawer-section-body">{children}</div>}
    </section>
  )
}

function PlayerOrder({ view }: { view: RoomView }) {
  const act = useAction()
  const active = view.players.filter((p) => !p.left)
  const [order, setOrder] = useState(active.map((p) => p.id))
  const activeKey = active.map((p) => p.id).join(",")
  // Follow server changes (joins, leaves, reorders by others).
  useEffect(() => setOrder(activeKey ? activeKey.split(",") : []), [activeKey])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const onDragEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const next = arrayMove(order, order.indexOf(String(e.active.id)), order.indexOf(String(e.over.id)))
    setOrder(next)
    act({ type: "reorderPlayers", order: next })
  }

  const byId = new Map(active.map((p) => [p.id, p]))
  return (
    <div className="stack-small">
      <p className="muted small">Raahaa pelaajat istumajärjestykseen. Hämyn vuoro kiertää tässä järjestyksessä.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ul className="player-order">
            {order.map((id) => {
              const p = byId.get(id)
              return p ? <SortablePlayer key={id} player={p} view={view} /> : null
            })}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  )
}

function SortablePlayer({ player, view }: { player: PlayerView; view: RoomView }) {
  const act = useAction()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: player.id })
  const style = { transform: CSS.Transform.toString(transform), transition }
  const status = player.connected ? null : player.away ? "poissa" : "ei yhteyttä"
  return (
    <li ref={setNodeRef} style={style} className={`player-row${isDragging ? " dragging" : ""}`}>
      <span className="drag-handle" {...attributes} {...listeners} aria-label={`Siirrä ${player.name}`}>
        ⋮⋮
      </span>
      <span className="player-name">
        <span className={`status-dot${player.connected ? " online" : ""}`} />
        {player.name}
        {player.id === view.hamyId && <span className="badge badge-hamy small">Hämy</span>}
        {player.id === view.me && <span className="muted small"> (sinä)</span>}
        {status && <span className="muted small"> · {status}</span>}
      </span>
      {player.id !== view.me && (
        <button
          className="icon-button remove"
          aria-label={`Poista ${player.name}`}
          onClick={() =>
            act(
              { type: "removePlayer", playerId: player.id },
              { message: `Poistetaanko ${player.name} pelistä?`, confirmLabel: "Poista", danger: true },
            )
          }
        >
          ✕
        </button>
      )}
    </li>
  )
}

export function Invite({ code }: { code: string }) {
  const toast = useToast()
  const url = `${window.location.origin}/r/${code}`
  const [qr, setQr] = useState<string | null>(null)

  useEffect(() => {
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: "#1e1e3c", light: "#ffffff" } })
      .then(setQr)
      .catch(() => setQr(null))
  }, [url])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast("Linkki kopioitu!")
    } catch {
      toast("Kopiointi ei onnistunut. Linkki: " + url, true)
    }
  }

  return <InviteContent code={code} url={url} qr={qr} onCopy={copy} />
}

function InviteContent({ code, url, qr, onCopy }: { code: string; url: string; qr: string | null; onCopy: () => void }) {
  const canShare = typeof navigator !== "undefined" && typeof navigator.share === "function"
  return (
    <div className="invite stack-small">
      <div className="invite-code">{code}</div>
      {qr && <img className="qr" src={qr} alt={`QR-koodi linkkiin ${url}`} width={200} height={200} />}
      <div className="invite-url muted small">{url}</div>
      <div className="row">
        <button className="btn btn-secondary" onClick={onCopy}>
          Kopioi linkki
        </button>
        {canShare && (
          <button
            className="btn btn-secondary"
            onClick={() => navigator.share({ title: "Rappakalja", text: "Liity Rappakalja-peliin!", url }).catch(() => {})}
          >
            Jaa
          </button>
        )}
      </div>
    </div>
  )
}
