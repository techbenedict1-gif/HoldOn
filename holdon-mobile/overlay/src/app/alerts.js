import React from 'react';
import { Screen, Card, T, Btn, Row, Hit } from '../components/ui';
import { useStore } from '../lib/store';

const h = React.createElement;
export default function AlertsScreen() {
  const [alerts, setAlerts] = useStore('alerts', []);
  return h(Screen, { title: 'Alerts', sub: 'New scams the community is seeing, and warnings about what you copied.' },
    alerts.length ? h(React.Fragment, null, ...alerts.map(a => h(Hit, { key: a.id, chip: new Date(a.t).toLocaleString(), quote: a.title, why: a.body, high: a.kind === 'clipboard' })), h(Row, null, h(Btn, { label: 'Clear all', kind: 'ghost', onPress: () => setAlerts([]) })))
      : h(Card, null, h(T, { k: 'p' }, 'Nothing yet. Turn on community protection in Shield to get scam radar alerts, and clipboard guard to check what you copy.')));
}
