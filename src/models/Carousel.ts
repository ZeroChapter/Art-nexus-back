import mongoose from 'mongoose';

const carouselSchema = new mongoose.Schema({
    slides: [{
        id: { type: String, required: true },
        url: { type: String, required: true }
    }]
});

export const Carousel = mongoose.model('Carousel', carouselSchema);