const GreenhouseModel = (() => {
  const maxima = {
    tempMin: 100, tempMax: 100, humidityMin: 100, soilMin: 100,
    soilMax: 100, lightMin: 60000, waterCritical: 100, co2Max: 5000,
  };

  function thresholdError(settings) {
    if (!settings || Object.entries(maxima).some(([key, max]) =>
      !Number.isFinite(settings[key]) || settings[key] < 0 || settings[key] > max
    )) return 'Проверьте пределы полей: проценты и температура от 0 до 100, свет до 60000, CO₂ до 5000.';
    if (settings.tempMin >= settings.tempMax) return 'Минимум температуры должен быть меньше максимума.';
    if (settings.soilMin >= settings.soilMax) return 'Нижняя граница влажности почвы должна быть меньше верхней.';
    return '';
  }

  function isSnapshot(value) {
    const sensors = ['temperature', 'humidity', 'soil', 'light', 'co2', 'waterLevel'];
    return Boolean(value && !thresholdError(value.settings) &&
      Array.isArray(value.zones) && value.zones.length &&
      value.zones.every(zone => zone && /^ZONE-\d+$/.test(zone.id) &&
        typeof zone.name === 'string' && typeof zone.crop === 'string' &&
        ['manual', 'auto'].includes(zone.mode) &&
        zone.actuators && typeof zone.actuators === 'object' &&
        sensors.every(key => Number.isFinite(zone[key]))) &&
      Array.isArray(value.events) && value.events.every(event =>
        event && typeof event.action === 'string' && typeof event.zoneId === 'string') &&
      Array.isArray(value.alerts) && value.alerts.every(alert =>
        alert && Number.isFinite(alert.id) && typeof alert.severity === 'string') &&
      Array.isArray(value.history) && value.history.every(row =>
        row && Number.isFinite(row.at) && sensors.every(key => Number.isFinite(row[key]))));
  }

  function selectEvents(events, source, query) {
    const text = query.trim().toLowerCase();
    return events.filter(event => {
      const sourceMatches = source === 'all' || (source === 'auto'
        ? ['auto', 'automation', 'safety'].includes(event.source)
        : event.source === source);
      return sourceMatches && (event.zoneId + ' ' + event.action).toLowerCase().includes(text);
    });
  }

  return { thresholdError, isSnapshot, selectEvents };
})();
if (typeof module !== 'undefined') module.exports = GreenhouseModel;
