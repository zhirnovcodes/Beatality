export interface FrameClock {
    request(callback: () => void): number
    cancel(id: number): void
    hidden(): boolean
    // Called when the page shows again. Returns the unsubscribe.
    onShow(listener: () => void): () => void
}

const windowClock: FrameClock = {
    request: (callback) => requestAnimationFrame(() => callback()),
    cancel: (id) => cancelAnimationFrame(id),
    hidden: () => document.visibilityState === 'hidden',
    onShow: (listener) => {
        const changed = () => {
            if (document.visibilityState !== 'hidden') {
                listener()
            }
        }
        document.addEventListener('visibilitychange', changed)
        return () => document.removeEventListener('visibilitychange', changed)
    },
}

// Keeps only the newest value and applies it once per animation frame.
// While the page is hidden it holds the value and applies it when the page shows again.
export class LatestPerFrame<T> {
    private pending: { value: T } | null = null
    private frame: number | null = null
    private readonly stopShow: () => void

    constructor(
        private readonly apply: (value: T) => void,
        private readonly clock: FrameClock = windowClock,
    ) {
        this.stopShow = clock.onShow(() => this.schedule())
    }

    push(value: T): void {
        this.pending = { value }
        this.schedule()
    }

    dispose(): void {
        if (this.frame !== null) {
            this.clock.cancel(this.frame)
            this.frame = null
        }
        this.pending = null
        this.stopShow()
    }

    private schedule() {
        if (this.frame !== null || !this.pending || this.clock.hidden()) {
            return
        }
        this.frame = this.clock.request(() => {
            this.frame = null
            const pending = this.pending
            this.pending = null
            if (pending) {
                this.apply(pending.value)
            }
        })
    }
}
