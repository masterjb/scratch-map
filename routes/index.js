import express from 'express';
var router = express.Router();

// import controllers
import {
  getHome,
  getMap,
  getView,
  postScratch
} from '../controllers/index.js';
import {
  getTimeline,
  getVisits,
  postVisit,
  putVisit,
  deleteVisit
} from '../controllers/visits.js';
import { getHistory, getHistoryCsv } from '../controllers/history.js';
import { getCountries } from '../controllers/countries.js';

router.get('/', getHome);
router.get('/timeline', getTimeline);
router.get('/history.csv', getHistoryCsv);
router.get('/history', getHistory);
router.get('/countries', getCountries);
router.get('/map/:mapType', getMap);
if (global.ENABLE_SHARE) router.get('/view/:mapType', getView);
router.post('/scratch', postScratch);
router.get('/api/visits/:mapType/:code', getVisits);
router.post('/api/visits/:mapType/:code', postVisit);
router.put('/api/visits/:mapType/:code/:visitId', putVisit);
router.delete('/api/visits/:mapType/:code/:visitId', deleteVisit);

export default router;
