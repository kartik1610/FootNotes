// Reads an imported Timeline file off the main thread. Nothing is sent anywhere.
importScripts('extract.js');
onmessage = async e => {
  try {
    postMessage({ say: 'Reading the file' });
    const data = JSON.parse(await e.data.file.text());
    postMessage({ done: TripFinder.extract(data, e.data.towns, { progress: say => postMessage({ say }) }) });
  } catch (err) {
    postMessage({ fail: err instanceof SyntaxError ? 'json' : String(err && err.message || err) });
  }
};
