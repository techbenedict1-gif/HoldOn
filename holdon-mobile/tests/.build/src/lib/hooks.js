const { useStore } = require('./store');
const { guessRegion } = require('./region');
function useRegion() { const [r, setR] = useStore('region', null); return [r || guessRegion(), setR]; }

module.exports.useRegion = useRegion;
module.exports.__esModule = true;
