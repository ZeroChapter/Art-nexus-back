import { Router } from 'express';
import * as carouselController from '../controllers/carouselController.js';

const router = Router();

router.get('/', carouselController.getSlides);
router.patch('/', carouselController.updateSlides);

export default router;
