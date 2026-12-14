'use client';
import React, { useState, useRef, useImperativeHandle } from 'react';
import styles from '../BlogEditor.module.css';

interface ImageUploaderProps {
  onImageInsert: (fileId: string) => void;
}

export interface ImageUploaderHandle {
  uploadFiles: (files: File[]) => Promise<void>;
}

interface UploadedImage {
  file_id: string;
  url: string;
  name: string;
  created_at: string;
}

/**
 * 画像アップロードコンポーネント
 * 
 * 画像のアップロードとギャラリー表示を提供します
 */
const ImageUploader = React.forwardRef<ImageUploaderHandle, ImageUploaderProps>(({ onImageInsert }, ref) => {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadedImages, setUploadedImages] = useState<UploadedImage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isGalleryLoading, setIsGalleryLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadInProgressRef = useRef(false);

  /**
   * 画像ファイル選択ハンドラ
   */
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    void uploadFiles(Array.from(files));
  };

  /**
   * ドラッグ&ドロップハンドラ
   */
  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();

    const files = getImageFiles(e.dataTransfer);
    if (files.length > 0) {
      await uploadFiles(files);
      return;
    }

    // 別のブラウザウィンドウからのドラッグでは、画像ではなくURLだけが
    // DataTransferに格納されることがある。
    const imageUrl = getDroppedImageUrl(e.dataTransfer);
    if (imageUrl) {
      try {
        const response = await fetch(imageUrl);
        if (!response.ok) throw new Error('ドラッグされた画像を取得できませんでした');

        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) {
          throw new Error('ドラッグされたデータは画像ではありません');
        }

        const fileName = getFileNameFromUrl(imageUrl, blob.type);
        await uploadFiles([new File([blob], fileName, { type: blob.type })]);
      } catch (error) {
        console.error('ドラッグ画像の取得エラー:', error);
        setError((error as Error).message || 'ドラッグされた画像を取得できませんでした');
      }
    }
  };

  /**
   * ドラッグオーバーハンドラ
   */
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  /**
   * ファイルアップロード処理
   */
  const uploadFiles = async (files: File[]) => {
    if (files.length === 0) return;
    if (uploadInProgressRef.current) {
      setError('別の画像をアップロード中です');
      return;
    }

    const imageFiles = files.filter(isImageFile);
    if (imageFiles.length === 0) {
      setError('画像ファイルを選択してください');
      return;
    }

    const oversizedFile = imageFiles.find(file => file.size > 5 * 1024 * 1024);
    if (oversizedFile) {
      setError(`「${oversizedFile.name}」は5MBを超えています`);
      return;
    }

    uploadInProgressRef.current = true;
    setIsUploading(true);
    setUploadProgress(0);
    setError(null);

    try {
      const uploadedFiles: UploadedImage[] = [];

      // file_create APIは単一ファイルを受け付けるため、複数選択時も1件ずつ送信する
      for (let i = 0; i < imageFiles.length; i++) {
        const file = imageFiles[i];
        const formData = new FormData();
        formData.append('file', file);

        const response = await fetch('/api/drive/file_create', {
          method: 'POST',
          body: formData,
        });

        const result = await response.json();
        if (!response.ok) {
          throw new Error(result.error || result.message || 'アップロードに失敗しました');
        }
        if (!result.file_id) {
          throw new Error('アップロード結果にファイルIDがありません');
        }

        uploadedFiles.push({
          file_id: result.file_id,
          url: `/api/drive/file/${result.file_id}`,
          name: file.name,
          created_at: new Date().toISOString(),
        });
        setUploadProgress(Math.round(((i + 1) / imageFiles.length) * 100));
      }

      // アップロードされた画像をリストに追加
      setUploadedImages(prev => [
        ...uploadedFiles,
        ...prev,
      ]);
    } catch (error) {
      console.error('画像アップロードエラー:', error);
      setError((error as Error).message || '画像のアップロードに失敗しました');
    } finally {
      uploadInProgressRef.current = false;
      setIsUploading(false);
      
      // ファイル入力をリセット
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      
      // 数秒後にプログレスバーをリセット
      setTimeout(() => {
        setUploadProgress(0);
      }, 3000);
    }
  };

  useImperativeHandle(ref, () => ({ uploadFiles }));
  
  /**
   * 画像をエディターに挿入する
   */
  const insertImage = (fileId: string) => {
    onImageInsert(fileId);
  };
  
  /**
   * サムネイルURLを生成する
   */
  const getThumbnailUrl = (fileId: string) => {
    return `/api/file/${fileId}/thumbnail`;
  };
  
  /**
   * アップロード済み画像リストを読み込む
   */
  React.useEffect(() => {
    const fetchUploadedImages = async () => {
      try {
        setIsGalleryLoading(true);
        const response = await fetch('/api/drive/file_list', {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
        });
        
        if (!response.ok) {
          throw new Error('画像の取得に失敗しました');
        }
        
        const result = await response.json();
        setUploadedImages(result.files || []);
      } catch (error) {
        console.error('画像リスト取得エラー:', error);
        setError('画像の読み込みに失敗しました');
      } finally {
        setIsGalleryLoading(false);
      }
    };
    
    fetchUploadedImages();
  }, []);
  
  return (
    <div className="space-y-4">
      {/* ファイルアップロード領域 */}
      <div
        className={`border-2 border-dashed p-4 rounded-md text-center ${
          isUploading ? 'bg-blue-50 border-blue-300 dark:bg-blue-900 dark:border-blue-700' : 'border-gray-300 hover:border-blue-400 dark:border-gray-600 dark:hover:border-blue-500'
        }`}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="image/*"
          onChange={handleFileSelect}
          className="hidden"
          id="image-upload"
        />
        <label
          htmlFor="image-upload"
          className="cursor-pointer block w-full"
        >
          {isUploading ? (
            <div className="space-y-2">
              <p className="dark:text-gray-300">アップロード中... {uploadProgress}%</p>
              <div className="w-full bg-gray-200 rounded-full h-2.5 dark:bg-gray-700">
                <div
                  className="bg-blue-600 h-2.5 rounded-full dark:bg-blue-500"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          ) : (
            <div>
              <p className="text-gray-500 dark:text-gray-400">
                画像をドラッグ&ドロップするか、ここをクリックしてアップロード
              </p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                対応フォーマット: JPG, PNG, GIF, WebP (最大 5MB)
              </p>
              <p className="text-xs text-gray-400 dark:text-gray-500 mt-1">
                本文入力欄への画像の貼り付けにも対応しています
              </p>
            </div>
          )}
        </label>
      </div>
      
      {/* エラーメッセージ */}
      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-2 rounded-md dark:bg-red-900 dark:border-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      
      {/* アップロード済み画像ギャラリー */}
      <div className="mt-4">
        <h3 className="text-lg font-medium mb-2 dark:text-white">アップロード済み画像</h3>
        
        {isGalleryLoading ? (
          <div className="flex justify-center py-8">
            <div className="animate-spin rounded-full h-8 w-8 border-t-2 border-b-2 border-blue-500 dark:border-blue-400"></div>
          </div>
        ) : uploadedImages.length === 0 ? (
          <p className="text-gray-500 dark:text-gray-400 text-center py-4">
            アップロードされた画像はありません
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {uploadedImages.map((image) => (
              <div
                key={image.file_id}
                className="border rounded-md overflow-hidden hover:border-blue-500 dark:border-gray-700 dark:hover:border-blue-500 cursor-pointer transition-colors"
                onClick={() => insertImage(image.file_id)}
                title={`クリックして「${image.name || image.file_id}」を挿入`}
              >
                <div className="aspect-square w-full relative bg-gray-100 dark:bg-gray-800">
                  <img
                    src={getThumbnailUrl(image.file_id)}
                    alt={image.name || image.file_id}
                    className="object-cover w-full h-full absolute inset-0"
                    loading="lazy"
                    onError={(e) => {
                      // サムネイル読み込みエラー時は代替表示
                      (e.target as HTMLImageElement).src = `/api/drive/file/${image.file_id}`;
                      (e.target as HTMLImageElement).classList.remove('object-cover');
                      (e.target as HTMLImageElement).classList.add('object-contain');
                    }}
                  />
                </div>
                <div className="text-xs truncate p-1 text-gray-700 dark:text-gray-300">
                  {image.name || image.file_id}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

ImageUploader.displayName = 'ImageUploader';

function getImageFiles(dataTransfer: DataTransfer): File[] {
  const itemFiles = Array.from(dataTransfer.items || [])
    .filter(item => item.kind === 'file')
    .map(item => item.getAsFile())
    .filter((file): file is File => file !== null && isImageFile(file));

  if (itemFiles.length > 0) return itemFiles;

  return Array.from(dataTransfer.files || []).filter(isImageFile);
}

function getDroppedImageUrl(dataTransfer: DataTransfer): string | null {
  const html = dataTransfer.getData('text/html');
  if (html) {
    const document = new DOMParser().parseFromString(html, 'text/html');
    const src = document.querySelector('img')?.getAttribute('src');
    if (src) {
      try {
        return new URL(src, window.location.href).href;
      } catch {
        return src;
      }
    }
  }

  const uriList = dataTransfer.getData('text/uri-list')
    .split('\n')
    .map(value => value.trim())
    .find(value => value && !value.startsWith('#'));
  if (uriList) return uriList;
  return null;
}

function isImageFile(file: File): boolean {
  return file.type.startsWith('image/') || /\.(?:jpe?g|png|gif|webp)$/i.test(file.name);
}

function getFileNameFromUrl(url: string, mimeType: string): string {
  try {
    const pathName = new URL(url).pathname;
    const name = decodeURIComponent(pathName.split('/').pop() || '');
    if (name) return name;
  } catch {
    // URLとして解析できない場合は、MIMEタイプから名前を生成する。
  }

  const extension = mimeType.split('/')[1]?.replace('jpeg', 'jpg') || 'png';
  return `dropped-image.${extension}`;
}

export default ImageUploader;
