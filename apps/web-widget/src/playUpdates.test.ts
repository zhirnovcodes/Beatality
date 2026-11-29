import { describe, expect, it, vi } from 'vitest'
import { TrackRegistry } from '../../../hosts/web/client/TrackRegistry'
import { LatestPerFrame, type FrameClock } from '../../../viewmodels/web/LatestPerFrame'
import { WebViewModel, type ViewState } from '../../../viewmodels/web/WebViewModel'

const wave = { samples: new Float32Array(4), right: new Float32Array(4), sampleRate: 48000 }

function state(names: readonly string[], missing: readonly boolean[], playhead: number): ViewState {
    return { names, missing, playing: true, sliceExp: 0, playhead, playSlot: 0, playTrack: 0 }
}

// Frames run only when the test says so. hidden and show stand in for the page's visibility.
function fakeClock() {
    let next = 1
    const frames = new Map<number, () => void>()
    const shows = new Set<() => void>()
    let hidden = false
    const clock: FrameClock = {
        request: (callback) => {
            frames.set(next, callback)
            return next++
        },
        cancel: (id) => {
            frames.delete(id)
        },
        hidden: () => hidden,
        onShow: (listener) => {
            shows.add(listener)
            return () => shows.delete(listener)
        },
    }
    return {
        clock,
        pending: () => frames.size,
        frame: () => {
            const due = [...frames.values()]
            frames.clear()
            for (const callback of due) {
                callback()
            }
        },
        hide: () => {
            hidden = true
        },
        show: () => {
            hidden = false
            for (const listener of shows) {
                listener()
            }
        },
    }
}

describe('playhead updates', () => {
    it('a playhead-only snapshot notifies the playhead, not the page', () => {
        const model = new WebViewModel()
        const names = ['kick.wav']
        const missing = [false]
        model.show(state(names, missing, 0))
        const page = vi.fn()
        const playhead = vi.fn()
        model.subscribe(page)
        model.play.subscribe(playhead)
        for (let at = 1; at <= 30; at++) {
            model.show(state(names, missing, at / 31))
        }
        expect(page).toHaveBeenCalledTimes(0)
        expect(playhead).toHaveBeenCalledTimes(30)
        expect(model.play.playhead).toBeCloseTo(30 / 31)
    })

    it('a renamed track notifies the page once', () => {
        const model = new WebViewModel()
        model.show(state(['kick.wav'], [false], 0))
        const page = vi.fn()
        model.subscribe(page)
        model.show(state(['snare.wav'], [false], 0))
        expect(page).toHaveBeenCalledTimes(1)
        expect(model.tracks.map((track) => track.name)).toEqual(['snare.wav'])
    })

    it('an unchanged registry hands out the same arrays', () => {
        const registry = new TrackRegistry()
        registry.add('kick.wav', wave)
        const names = registry.list()
        const missing = registry.missingList()
        expect(registry.list()).toBe(names)
        expect(registry.missingList()).toBe(missing)
        registry.add('snare.wav', wave, true)
        expect(registry.list()).not.toBe(names)
        expect(registry.list()).toEqual(['kick.wav', 'snare.wav'])
        expect(registry.missingList()).toEqual([false, true])
        expect(names).toEqual(['kick.wav'])
        const before = registry.list()
        registry.removeAt(0)
        expect(registry.list()).toEqual(['snare.wav'])
        expect(before).toEqual(['kick.wav', 'snare.wav'])
    })

    it('applies only the last snapshot of a frame, once', () => {
        const fake = fakeClock()
        const apply = vi.fn()
        const frames = new LatestPerFrame<number>(apply, fake.clock)
        frames.push(1)
        frames.push(2)
        frames.push(3)
        expect(fake.pending()).toBe(1)
        expect(apply).not.toHaveBeenCalled()
        fake.frame()
        expect(apply).toHaveBeenCalledTimes(1)
        expect(apply).toHaveBeenCalledWith(3)
        fake.frame()
        expect(apply).toHaveBeenCalledTimes(1)
    })

    it('keeps snapshots while the page is hidden and applies the latest once on show', () => {
        const fake = fakeClock()
        const apply = vi.fn()
        const frames = new LatestPerFrame<number>(apply, fake.clock)
        fake.hide()
        frames.push(1)
        frames.push(2)
        expect(fake.pending()).toBe(0)
        fake.frame()
        expect(apply).not.toHaveBeenCalled()
        fake.show()
        fake.frame()
        expect(apply).toHaveBeenCalledTimes(1)
        expect(apply).toHaveBeenCalledWith(2)
    })

    it('an off-screen playhead keeps its place and draws once when it comes back', () => {
        const model = new WebViewModel()
        const playhead = vi.fn()
        model.play.subscribe(playhead)
        model.play.setVisible(false)
        model.play.set({ playhead: 0.25, playSlot: 1, playTrack: 0 })
        model.play.set({ playhead: 0.5, playSlot: 2, playTrack: 0 })
        expect(playhead).not.toHaveBeenCalled()
        model.play.setVisible(true)
        expect(playhead).toHaveBeenCalledTimes(1)
        expect(model.play.playhead).toBe(0.5)
    })
})
