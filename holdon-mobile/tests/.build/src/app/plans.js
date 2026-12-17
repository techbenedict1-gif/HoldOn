const React = (require('react').default || require('react')); const { useState, useEffect } = require('react');
const { View, Alert } = require('react-native');
const { Screen, Card, T, Btn, Bullets, Row } = require('../components/ui');
const { useStore } = require('../lib/store');
const { ready, plans : fetchPlans } = require('../lib/cloud');

const h = React.createElement;
/** Fallback copy. The live numbers come from your server so you can change prices without shipping an app update. */
const DEFAULT = [
  { id: 'free', name: 'Free', price: 'Free forever', blurb: 'Everything that keeps you safe, because every free user helps protect everyone.', items: ['Unlimited checks on your phone', 'Community threat feed and reports', '100 deep link checks a month', 'Training, simulator and recovery help'] },
  { id: 'plus', name: 'Plus', price: '$1.99 a month', blurb: 'For people who handle money online every day.', items: ['5,000 deep checks a month', 'Family code and shared warnings', 'Priority threat updates', 'Call and notification guard on Android'] },
  { id: 'business', name: 'Business', price: '$3 per person a month', blurb: 'For small teams without a security department.', items: ['Payment-change verification with audit records', 'Lookalike-domain monitoring', 'Team rules and drills', 'One shared security contact'] }
];
function PlansScreen() {
  const [plan, setPlan] = useStore('plan', 'free'); const [cloud] = useStore('cloud', { on: false, base: '', key: '' }); const [live, setLive] = useState(null);
  useEffect(() => { if (ready(cloud)) fetchPlans(cloud).then(setLive).catch(() => {}); }, [cloud && cloud.base]);
  const buy = p => Alert.alert('Connect payments first', 'Add Google Play Billing, App Store billing (for example through RevenueCat) or Paystack, then call your server so it can unlock ' + p.name + '. See the cloud README, section Payments.');
  return h(Screen, { title: 'Plans', sub: 'Protection is free. Paying unlocks deeper checks, which cost real money to run.' },
    ...DEFAULT.map(p => h(Card, { key: p.id, accent: plan === p.id ? '#0B7A75' : undefined }, h(T, { k: 'big' }, p.name), h(T, { k: 'b', style: { marginTop: 2 } }, (live && live[p.id] && live[p.id].priceMonthly ? '$' + live[p.id].priceMonthly + ' a month' : p.price)), h(T, { k: 'hint', style: { marginTop: 4 } }, p.blurb), h(Bullets, { items: p.items }),
      h(Row, null, plan === p.id ? h(T, { k: 'b' }, 'Your current plan') : h(Btn, { label: p.id === 'free' ? 'Switch to Free' : 'Choose ' + p.name, kind: p.id === 'free' ? 'ghost' : 'primary', onPress: () => (p.id === 'free' ? setPlan('free') : buy(p)) })))),
    h(T, { k: 'hint', style: { marginTop: 12 } }, 'Telecom operators, banks and other organisations: HoldOn offers a scoring API with usage-based pricing. Contact the team for a pilot.'));
}

module.exports.default = PlansScreen;
module.exports.__esModule = true;
