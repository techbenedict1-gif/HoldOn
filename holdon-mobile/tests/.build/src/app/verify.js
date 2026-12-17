const React = (require('react').default || require('react')); const { useState } = require('react');
const { View } = require('react-native');
const { Screen, Seg } = require('../components/ui');
const { OfferTool, PayTool, InvoiceTool, DomainTool, PersonTool, CryptoTool } = require('../components/VerifyTools');
const { useRegion } = require('../lib/hooks');

const h = React.createElement;
function VerifyScreen() {
  const [region] = useRegion(); const [tab, setTab] = useState('offer');
  return h(Screen, { title: 'Verify before you trust', sub: 'Offers, payments, invoices, websites, people and crypto addresses. Check independently, then decide.' },
    h(Seg, { items: [['offer', 'Offer'], ['pay', 'Payment'], ['inv', 'Invoice'], ['dom', 'Your domain'], ['who', 'Person or business'], ['cry', 'Crypto']], value: tab, onChange: setTab }),
    tab === 'offer' ? h(OfferTool, { region }) : null, tab === 'pay' ? h(PayTool) : null, tab === 'inv' ? h(InvoiceTool) : null,
    tab === 'dom' ? h(DomainTool) : null, tab === 'who' ? h(PersonTool, { region }) : null, tab === 'cry' ? h(CryptoTool) : null);
}

module.exports.default = VerifyScreen;
module.exports.__esModule = true;
