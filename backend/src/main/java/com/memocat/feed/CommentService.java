package com.memocat.feed;

import com.memocat.auth.dto.UserDto;
import com.memocat.domain.Asset;
import com.memocat.domain.Comment;
import com.memocat.domain.CommentReaction;
import com.memocat.domain.Post;
import com.memocat.domain.User;
import com.memocat.feed.dto.CommentDto;
import com.memocat.feed.dto.CommentReactionDto;
import com.memocat.feed.dto.PhotoDto;
import com.memocat.repository.AssetRepository;
import com.memocat.repository.CommentReactionRepository;
import com.memocat.repository.CommentRepository;
import com.memocat.repository.PostRepository;
import com.memocat.repository.UserRepository;
import com.memocat.web.CommonError;
import com.memocat.web.ContentValidationException;
import com.memocat.web.ForbiddenException;
import com.memocat.web.PageResponse;
import com.memocat.web.ResourceNotFoundException;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class CommentService {

    private static final int MAX_TEXT = 1000;
    private static final int MAX_PAGE_SIZE = 100;

    private final CommentRepository commentRepository;
    private final PostRepository postRepository;
    private final UserRepository userRepository;
    private final CommentReactionRepository reactionRepository;
    private final AssetRepository assetRepository;
    private final ApplicationEventPublisher events;

    public CommentService(CommentRepository commentRepository,
                          PostRepository postRepository,
                          UserRepository userRepository,
                          CommentReactionRepository reactionRepository,
                          AssetRepository assetRepository,
                          ApplicationEventPublisher events) {
        this.commentRepository = commentRepository;
        this.postRepository = postRepository;
        this.userRepository = userRepository;
        this.reactionRepository = reactionRepository;
        this.assetRepository = assetRepository;
        this.events = events;
    }

    @Transactional(readOnly = true)
    public PageResponse<CommentDto> list(Long postId, int page, int size) {
        requirePost(postId);
        Pageable pageable = PageRequest.of(Math.max(page, 0), clampSize(size));
        Page<Comment> result = commentRepository.findThreads(postId, pageable);
        List<Long> ids = result.getContent().stream().map(Comment::getId).toList();
        Map<Long, List<CommentReactionDto>> reactions = ids.isEmpty() ? Map.of()
                : reactionRepository.findByCommentIdInOrderByCreatedAtAsc(ids).stream().collect(Collectors.groupingBy(
                        CommentReaction::getCommentId, Collectors.mapping(CommentReactionDto::from, Collectors.toList())));
        return PageResponse.of(result, c -> toDto(c, reactions.getOrDefault(c.getId(), List.of())));
    }

    /** A comment, or a reply to {@code parentId} (a reply to a reply joins that same thread). */
    @Transactional
    public CommentDto create(String username, Long postId, String text, Long parentId, Long imageAssetId) {
        User author = requireUser(username);
        Post post = requirePost(postId);
        Comment parent = parentId == null ? null : threadOf(parentId, post);
        Asset image = imageAssetId == null ? null : imageOf(imageAssetId, author);
        Comment draft = new Comment(post, author, validateText(text, image != null), parent);
        draft.setImageAsset(image);
        Comment comment = commentRepository.save(draft);
        List<Long> mentioned = Mentions.in(comment.getText(), userRepository.findAll(), author.getId());
        events.publishEvent(FeedActivity.comment(author, post, comment, mentioned));
        return toDto(comment, List.of());
    }

    /** A photo or GIF the author sent (a picture only). */
    private Asset imageOf(Long assetId, User author) {
        Asset a = assetRepository.findById(assetId)
                .orElseThrow(() -> new ContentValidationException(FeedError.IMAGE_GONE));
        if (!a.getContentType().startsWith("image/")) {
            throw new ContentValidationException(FeedError.COMMENT_IMAGES_ONLY);
        }
        if (!a.getUploader().getId().equals(author.getId())) {
            throw new ForbiddenException(FeedError.IMAGE_NOT_YOURS);
        }
        return a;
    }

    private Comment threadOf(Long parentId, Post post) {
        Comment parent = commentRepository.findById(parentId)
                .filter(c -> c.getPost().getId().equals(post.getId()))
                .orElseThrow(() -> new ContentValidationException(FeedError.COMMENT_NOT_FOUND));
        return parent.getParent() == null ? parent : parent.getParent();
    }

    @Transactional
    public void delete(String username, Long commentId) {
        User user = requireUser(username);
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ResourceNotFoundException(FeedError.COMMENT_NOT_FOUND));
        if (!comment.getAuthor().getId().equals(user.getId())) {
            throw new ForbiddenException(FeedError.COMMENT_NOT_YOURS);
        }
        commentRepository.delete(comment);
    }

    /** Changes the words of my own comment (its photo stays); the same words again change nothing. */
    @Transactional
    public CommentDto edit(String username, Long commentId, String text) {
        User user = requireUser(username);
        Comment comment = commentRepository.findById(commentId)
                .orElseThrow(() -> new ResourceNotFoundException(FeedError.COMMENT_NOT_FOUND));
        if (!comment.getAuthor().getId().equals(user.getId())) {
            throw new ForbiddenException(FeedError.COMMENT_NOT_YOURS);
        }
        String words = validateText(text, comment.getImageAsset() != null);
        if (!words.equals(comment.getText())) {
            comment.edit(words, Instant.now());
        }
        List<CommentReactionDto> reactions = reactionRepository.findByCommentIdOrderByCreatedAtAsc(commentId).stream()
                .map(CommentReactionDto::from).toList();
        return toDto(comment, reactions);
    }

    private CommentDto toDto(Comment comment, List<CommentReactionDto> reactions) {
        return new CommentDto(
                comment.getId(),
                UserDto.from(comment.getAuthor()),
                comment.getText(),
                comment.getCreatedAt(),
                reactions,
                comment.getParent() == null ? null : comment.getParent().getId(),
                comment.getImageAsset() == null ? null : PhotoDto.from(comment.getImageAsset()),
                comment.getEditedAt());
    }

    /** Text is optional when the comment carries a photo or GIF. */
    private String validateText(String text, boolean hasImage) {
        if (text == null || text.isBlank()) {
            if (hasImage) {
                return "";
            }
            throw new ContentValidationException(FeedError.COMMENT_EMPTY);
        }
        if (text.length() > MAX_TEXT) {
            throw new ContentValidationException(FeedError.COMMENT_TOO_LONG, MAX_TEXT);
        }
        return text;
    }

    private User requireUser(String username) {
        return userRepository.findByUsername(username)
                .orElseThrow(() -> new ResourceNotFoundException(CommonError.ACCOUNT_NOT_FOUND));
    }

    private Post requirePost(Long postId) {
        return postRepository.findById(postId)
                .orElseThrow(() -> new ResourceNotFoundException(FeedError.POST_NOT_FOUND));
    }

    private int clampSize(int size) {
        if (size <= 0) {
            return 20;
        }
        return Math.min(size, MAX_PAGE_SIZE);
    }
}
