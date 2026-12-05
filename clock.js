export function berlinLights(hours, minutes) {
    return [Math.floor(hours / 5), hours % 5, Math.floor(minutes / 5), minutes % 5];
}

export function binaryBits(value) {
    return [32, 16, 8, 4, 2, 1].map(weight => Boolean(value & weight));
}

export function parseDuration(input) {
    const fields = input.trim().split(':');
    if (fields.length > 3 || !fields.every(field => /^[0-9]+$/.test(field)))
        return null;

    const parts = fields.map(Number);
    if (parts.slice(1).some(value => value >= 60))
        return null;

    const seconds = parts.length === 1
        ? parts[0] * 60
        : parts.reduce((total, value) => total * 60 + value, 0);
    return seconds > 0 && seconds <= 359999 ? seconds : null;
}

export function formatDuration(seconds) {
    const minutes = Math.floor(seconds / 60);
    const parts = minutes < 60
        ? [minutes, seconds % 60]
        : [Math.floor(minutes / 60), minutes % 60, seconds % 60];
    return parts.map(value => String(value).padStart(2, '0')).join(':');
}

export function timerState(deadline, now) {
    if (!deadline)
        return {seconds: 0, expired: false};

    const seconds = Math.max(0, Math.ceil((deadline - now) / 1000));
    return {seconds, expired: seconds === 0};
}
