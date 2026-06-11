import { Carousel } from '../models/Carousel.js';

interface CarouselSlide {
    id: string;
    url: string;
}

export const getCarouselSlides = async (): Promise<CarouselSlide[]> => {
    let data = await Carousel.findOne();
    if (!data) {
        data = await Carousel.create({ slides: [] });
    }
    return data.slides;
};

export const updateCarouselSlides = async (slides: CarouselSlide[]): Promise<CarouselSlide[]> => {
    const updated = await Carousel.findOneAndUpdate(
        {},
        { $set: { slides } },
        { new: true, upsert: true },
    );
    return updated!.slides;
};
