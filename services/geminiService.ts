
import { GoogleGenAI, Type } from "@google/genai";

export const summarizeNote = async (content: string): Promise<string> => {
  if (!content || content.length < 20) return "Nội dung quá ngắn để tóm tắt.";
  
  try {
    // Luôn khởi tạo instance mới với process.env.API_KEY trực tiếp
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Hãy tóm tắt nội dung ghi chú sau bằng 2 câu ngắn gọn, tập trung vào ý chính: \n\n${content}`,
      config: {
        temperature: 0.5,
        topP: 0.95,
      }
    });
    // Sử dụng thuộc tính .text (không phải phương thức)
    return response.text || "Không thể tạo tóm tắt.";
  } catch (error) {
    console.error("AI Error:", error);
    return "Dịch vụ AI hiện không khả dụng.";
  }
};

export const suggestTags = async (content: string): Promise<string[]> => {
  if (!content || content.length < 10) return [];

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Phân tích ghi chú này và gợi ý 3 tag ngắn gọn. Chỉ trả về định dạng mảng JSON các chuỗi. \n\n${content}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: { type: Type.STRING }
        }
      }
    });
    
    try {
      const text = response.text || "[]";
      return JSON.parse(text.trim());
    } catch {
      return [];
    }
  } catch (error) {
    console.error("Tagging Error:", error);
    return [];
  }
};
