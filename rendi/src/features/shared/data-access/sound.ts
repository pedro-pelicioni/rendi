import { useStore } from '@nanostores/react'
import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio'
import { atom } from 'nanostores'

import { readJson, writeJson } from '@/features/shared/data-access/storage'

/** Rendi's own chiptune effects, generated for the app: square and triangle waves, under a second each. */
const SOURCES = {
  blip: require('../../../../assets/sounds/blip.wav'),
  block: require('../../../../assets/sounds/block.wav'),
  coin: require('../../../../assets/sounds/coin.wav'),
  hit: require('../../../../assets/sounds/hit.wav'),
  levelup: require('../../../../assets/sounds/levelup.wav'),
  quest: require('../../../../assets/sounds/quest.wav'),
  talk: require('../../../../assets/sounds/talk.wav'),
  victory: require('../../../../assets/sounds/victory.wav'),
} as const

export type SoundName = keyof typeof SOURCES

const VOLUME: Partial<Record<SoundName, number>> = { blip: 0.45, talk: 0.25 }
const KEY = 'sound-on'

export const $soundOn = atom<boolean>(readJson<boolean>(KEY, true))

export function setSoundOn(on: boolean) {
  writeJson(KEY, on)
  $soundOn.set(on)
}

export function useSoundOn() {
  return useStore($soundOn)
}

const players = new Map<SoundName, AudioPlayer>()
let modeSet = false

/** Plays an effect over whatever else is playing, never stopping the person's music. Silent on any failure. */
export function play(name: SoundName) {
  if (!$soundOn.get()) return
  try {
    if (!modeSet) {
      modeSet = true
      void setAudioModeAsync({ interruptionMode: 'mixWithOthers', playsInSilentMode: false }).catch(() => undefined)
    }
    let player = players.get(name)
    if (!player) {
      player = createAudioPlayer(SOURCES[name])
      player.volume = VOLUME[name] ?? 0.7
      players.set(name, player)
    }
    void player.seekTo(0).catch(() => undefined)
    player.play()
  } catch {
    // Sound is a nicety; the app works the same without it.
  }
}
