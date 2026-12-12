import { MixPlayer } from './MixPlayer'

/**
 * One player for the whole app. Its <video> element is created here and mounted by the stage,
 * so the audio graph (createMediaElementSource works once per element) survives React remounts.
 */
const video = document.createElement('video')
video.playsInline = true
video.className = 'size-full object-contain bg-black'

export const player = new MixPlayer(video)
export const videoElement = video
