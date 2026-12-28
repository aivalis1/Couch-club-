# Temporary: makes each launch of the app open Send and press one sharing button.
import re
p = 'src/app/_layout.tsx'; s = open(p).read()
s = s.replace("  if (auth.loading) {", "  useEffect(() => { setTimeout(() => router.push('/send?kind=show&id=81723&name=The%20Gilded%20Age&poster=%2FxUWUODKPIilQoFUzjHM6wKJkP3Y.jpg&year=2022' as never), 3000); }, []);\n  if (auth.loading) {", 1)
open(p, 'w').write(s)
p = 'src/components/ShareOutside.tsx'; s = open(p).read()
s = s.replace("import { useState, type", "import AsyncStorage from '@react-native-async-storage/async-storage';\nimport { useEffect, useState, type")
i = s.index("  return (\n    <View style={styles.wrap}>")
s = s[:i] + """  // eslint-disable-next-line
  useEffect(() => {
    setTimeout(async () => {
      const n = Number((await AsyncStorage.getItem('probe')) ?? '0');
      await AsyncStorage.setItem('probe', String(n + 1));
      const say = (x: string) => console.error('PROBE ' + n + ' ' + x);
      const t = Date.now();
      if (n % 5 === 0) {
        say('picture only');
        try { const uri = await make(item.picture, note); say('drawn ' + uri.length + ' in ' + (Date.now() - t)); say('file ' + (await pictureFile(uri)).slice(0, 60)); } catch (e) { say('drawing failed: ' + e + ' in ' + (Date.now() - t)); }
        try { say('card ' + (await cardFile(item.url)).slice(-40)); } catch (e) { say('card failed: ' + e); }
      } else if (n % 5 === 1) { say('instagram'); await viaPicture('Instagram'); say('instagram done ' + (Date.now() - t)); }
      else if (n % 5 === 4) { say('more'); await more(); say('more done'); }
      else {
        const s = SOCIAL[n % 5 === 2 ? 1 : 2];
        say('open ' + s.name);
        try { await Linking.openURL(socialShareLink(s.to, item, note)); say('opened'); } catch (e) { say('open failed: ' + e); }
      }
    }, 4000);
  }, []);
  useEffect(() => { if (problem) console.error('PROBE message on screen: ' + problem); }, [problem]);
""" + s[i:]
open(p, 'w').write(s)
