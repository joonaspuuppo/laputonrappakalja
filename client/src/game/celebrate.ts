import confetti from "canvas-confetti"

const colors = ["#f5c542", "#ff7a59", "#7dd3fc", "#a78bfa", "#ffffff"]

export function celebrate(big = false) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
  confetti({
    particleCount: big ? 160 : 70,
    spread: big ? 100 : 70,
    startVelocity: big ? 45 : 35,
    origin: { y: 0.6 },
    colors,
    disableForReducedMotion: true,
  })
  if (big) {
    setTimeout(() => confetti({ particleCount: 80, angle: 60, spread: 60, origin: { x: 0, y: 0.7 }, colors }), 250)
    setTimeout(() => confetti({ particleCount: 80, angle: 120, spread: 60, origin: { x: 1, y: 0.7 }, colors }), 400)
  }
}
