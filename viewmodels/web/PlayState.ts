export interface PlayPosition {
    // 0 at the start of the loop, just under 1 at the end.
    playhead: number
    // -1 when nothing is heard.
    playSlot: number
    playTrack: number
}

// What moves every frame. Only the playhead line and the playing highlights listen,
// so a playhead move does not re-render the page.
export class PlayState implements PlayPosition {
    playhead = 0
    playSlot = -1
    playTrack = -1

    private listeners = new Set<() => void>()
    private visible = true
    // Moved while off-screen; told once when it comes back.
    private stale = false

    subscribe(listener: () => void): () => void {
        this.listeners.add(listener)
        return () => {
            this.listeners.delete(listener)
        }
    }

    set(position: PlayPosition): void {
        if (position.playhead === this.playhead && position.playSlot === this.playSlot && position.playTrack === this.playTrack) {
            return
        }
        this.playhead = position.playhead
        this.playSlot = position.playSlot
        this.playTrack = position.playTrack
        if (!this.visible) {
            this.stale = true
            return
        }
        this.notify()
    }

    // Off-screen keeps the latest position. Back on screen draws it once if it moved.
    setVisible(visible: boolean): void {
        this.visible = visible
        if (visible && this.stale) {
            this.stale = false
            this.notify()
        }
    }

    private notify() {
        for (const listener of this.listeners) {
            listener()
        }
    }
}
