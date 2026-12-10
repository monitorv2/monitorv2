const { chromium } = require('playwright');
const fs = require('fs');
const TOKEN = "9012247652:AAEu_tUCjV1r8byQum4apjOAhkqTRz9YVGQ";
const CHAT_ID = "5490779836";

async function sendTelegram(msg) {
  await fetch(`https://api.telegram.org/bot${TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT_ID, text: msg })
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
  });
  try {
    await page.goto('https://patrilog.com/', { waitUntil: 'networkidle', timeout: 60000 });
    await page.waitForTimeout(5000);

    const text = await page.evaluate(async () => {
      const r = await fetch('/api/getLots.php?filter_surface=[0,20000]&filter_type=all&filter_destination=all', {
        headers: { 'X-Requested-With': 'XMLHttpRequest' }
      });
      return await r.text();
    });

    const lots = JSON.parse(text);
    console.log('Total lots now:', lots.length);

    let known = {};
    if (fs.existsSync('known_lots.json')) {
      try {
        known = JSON.parse(fs.readFileSync('known_lots.json', 'utf8'));
        console.log('Known lots before:', Object.keys(known).length);
      } catch (e) {
        console.log('known_lots.json corrupted, starting fresh');
        known = {};
      }
    } else {
      console.log('First run - saving all lots as known, no alert for old ones');
    }
    const isFirstRun = Object.keys(known).length === 0;

    let newKnown = {};
    let alerts = 0;

    for (const l of lots) {
      const key = `${l.num}-${l.surf}-${l.type}-${l.destination}`;
      newKnown[key] = { etat: l.etat, prix: l.prix_total, surf: l.surf };
      const etat = String(l.etat || '').toLowerCase();

      // 1. لوط جديد قاع ما كانش
      if (!isFirstRun && !known[key]) {
        console.log('NEW LOT FOUND:', key, l.etat);
        await sendTelegram(`🆕 PATRILOG - LOT JDID BAN!\n\nLot: ${l.num}\nSurface: ${l.surf}\nType: ${l.type}\nDestination: ${l.destination}\nPrix total: ${l.prix_total}\nEtat: ${l.etat}\n\nHada lot jdid ma kanch men 9bel, dkhol choufo daba: https://patrilog.com/`);
        alerts++;
      }
      // 2. لوط قديم تبدلات حالتو لـ Libre
      else if (!isFirstRun && known[key] && known[key].etat !== l.etat && etat === 'libre') {
        console.log('LOT BECAME LIBRE:', key);
        await sendTelegram(`🚨 PATRILOG - LOT WLA LIBRE!\n\nLot: ${l.num}\nSurface: ${l.surf}\nPrix total: ${l.prix_total}\nKan: ${known[key].etat} -> Wla: ${l.etat}\n\nDkhol daba: https://patrilog.com/`);
        alerts++;
      }
    }

    fs.writeFileSync('known_lots.json', JSON.stringify(newKnown, null, 2));
    console.log('Saved', Object.keys(newKnown).length, 'lots. Alerts sent:', alerts);

  } catch (e) {
    console.log('Error:', e);
  }
  await browser.close();
})();
