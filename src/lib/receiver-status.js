'use strict';

function radioStatus(radio, { installed = true, idleWhenAmber = false } = {}) {
  if (!installed) return 'not_installed';
  const status = String(radio?.status || '').toLowerCase();
  if (status === 'green') return 'connected';
  if (status === 'amber') return idleWhenAmber ? 'idle' : 'degraded';
  if (status === 'red') return 'offline';
  return 'unknown';
}

function receiverSources(piaware, dump978) {
  const uatInstalled = piaware?.uat_enabled === true || !!dump978;
  const uatRadio = piaware?.uat_radio || null;
  let uatStatus = radioStatus(uatRadio, { installed: uatInstalled, idleWhenAmber: true });
  if (uatStatus === 'unknown' && dump978) uatStatus = 'connected';

  return {
    modes: {
      key: 'modes',
      name: 'Mode S / ADS-B',
      band: '1090 MHz',
      installed: true,
      status: radioStatus(piaware?.radio),
      message: piaware?.radio?.message || '',
      map_url: '/tar1090/',
    },
    uat: {
      key: 'uat',
      name: 'UAT',
      band: '978 MHz',
      installed: uatInstalled,
      enabled: piaware?.uat_enabled === true,
      status: uatStatus,
      message: uatRadio?.message || (dump978 ? 'UAT receiver is reachable' : ''),
      aircraft: Array.isArray(dump978?.aircraft) ? dump978.aircraft.length : null,
      messages: Number.isFinite(Number(dump978?.messages)) ? Number(dump978.messages) : null,
      map_url: '/uat978/',
    },
  };
}

module.exports = { radioStatus, receiverSources };
