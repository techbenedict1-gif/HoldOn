import React, { useState } from 'react';
import { View } from 'react-native';
import { Screen, Seg } from '../components/ui';
import { OfferTool, PayTool, InvoiceTool, DomainTool, PersonTool, CryptoTool } from '../components/VerifyTools';
import { useRegion } from '../lib/hooks';

const h = React.createElement;
export default function VerifyScreen() {
  const [region] = useRegion(); const [tab, setTab] = useState('offer');
  return h(Screen, { title: 'Verify before you trust', sub: 'Offers, payments, invoices, websites, people and crypto addresses. Check independently, then decide.' },
    h(Seg, { items: [['offer', 'Offer'], ['pay', 'Payment'], ['inv', 'Invoice'], ['dom', 'Your domain'], ['who', 'Person or business'], ['cry', 'Crypto']], value: tab, onChange: setTab }),
    tab === 'offer' ? h(OfferTool, { region }) : null, tab === 'pay' ? h(PayTool) : null, tab === 'inv' ? h(InvoiceTool) : null,
    tab === 'dom' ? h(DomainTool) : null, tab === 'who' ? h(PersonTool, { region }) : null, tab === 'cry' ? h(CryptoTool) : null);
}
